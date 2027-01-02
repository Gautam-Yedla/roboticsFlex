// Follows the user's wires: what has power, what would be damaged, and what each motor obeys.
// It knows connections, voltage and direction only. It is not a full electrical simulation.

import type { Circuit, Drive, Fault, MotorEnd, Pin, Pins, ProgramUse, Side, Wire, WiredRobot, Workshop } from './types';

/** What a motor obeys when its two ends are wired as the program expects. */
export const CORRECT_DRIVE: Drive = {
  left: { a: { signal: 'leftForward' }, b: { signal: 'leftBack' } },
  right: { a: { signal: 'rightForward' }, b: { signal: 'rightBack' } },
};

const SIDES: Side[] = ['left', 'right'];
const MOTORS = { left: 'motorLeft', right: 'motorRight' };
const WHEEL_SIGNALS: ProgramUse[] = ['leftForward', 'leftBack', 'rightForward', 'rightBack'];

/** Every connection point on this robot, as { 'part.pin': details }. */
export function listPins(robot: Omit<WiredRobot, 'wires'>, workshop: Workshop): Record<string, Pin & { part: string }> {
  const parts: Record<string, { pins: Pins }> = {
    battery: workshop.battery[robot.battery],
    chip: workshop.board[robot.board],
    driver: workshop.driver[robot.driver],
    motorLeft: workshop.motor[robot.motor],
    motorRight: workshop.motor[robot.motor],
  };
  if (robot.sensors.length > 0) parts.sensor = workshop.sensors[robot.sensors[0]];
  if (robot.servo) {
    parts.servo = workshop.servo[robot.servo];
    // The board brings out one more signal pin for the servo.
    const chip = parts.chip as { pins: Record<string, Pin> };
    parts.chip = { pins: { ...chip.pins, p9: { source: true, maxV: 5.5, maxA: 0.012 } } };
  }
  if (robot.line) parts.line = workshop.line[robot.line];
  const pins: Record<string, Pin & { part: string }> = {};
  for (const [part, { pins: own }] of Object.entries(parts)) {
    for (const [pin, details] of Object.entries(own)) pins[`${part}.${pin}`] = { part, ...details };
  }
  return pins;
}

/** Groups pins that are joined by wires. Returns a function that gives the group of a pin. */
function joinPins(names: string[], wires: Wire[]): (name: string) => string[] {
  const group = new Map<string, string[]>(names.map((name) => [name, [name]]));
  for (const [from, to] of wires) {
    const a = group.get(from);
    const b = group.get(to);
    if (!a || !b || a === b) continue;
    const joined = [...a, ...b];
    for (const name of joined) group.set(name, joined);
  }
  return (name) => group.get(name) || [];
}

/** Checks the wiring. `faults` is in order of importance; `stopsRun` faults keep the robot from starting. */
export function readCircuit(robot: WiredRobot, workshop: Workshop): Circuit {
  const pins = listPins(robot, workshop);
  const names = Object.keys(pins);
  const netOf = joinPins(names, robot.wires);
  const joined = (a: string, b: string) => netOf(a).includes(b);
  const onPlus = (pin: string) => joined('battery.plus', pin);
  const onMinus = (pin: string) => joined('battery.minus', pin);

  const packV = workshop.battery[robot.battery].voltage;
  const board = workshop.board[robot.board];
  const motor = workshop.motor[robot.motor];
  const program = Object.fromEntries(
    Object.entries(board.program).map(([use, pin]) => [use, `chip.${pin}`]),
  ) as Record<ProgramUse, string>;
  const signalOf = (pin: string) => WHEEL_SIGNALS.find((use) => joined(program[use], pin));
  const driverOuts = names.filter((name) => pins[name].input);

  const faults: Fault[] = [];
  const add = (code: string, params: Fault['params'], stopsRun: boolean) => faults.push({ code, params, stopsRun });

  // 1. Dangerous: the power check refuses to switch on.
  if (onPlus('battery.minus')) add('SHORT_CIRCUIT', {}, true);
  else {
    const backwards = ['chip', 'driver', 'sensor', 'servo', 'line'].filter((part) => onPlus(`${part}.gnd`) && onMinus(`${part}.power`));
    if (backwards.length > 0) {
      const all = backwards.includes('chip') && backwards.includes('driver');
      add('POWER_BACKWARDS', { part: all ? 'battery' : backwards[0], voltageV: packV }, true);
    }

    // The driver passes the battery's voltage on to its outputs.
    const hasPackVoltage = (pin: string) => onPlus(pin) || driverOuts.some((out) => joined(out, pin));
    for (const name of names) {
      const { part, maxV } = pins[name];
      if (maxV !== undefined && packV > maxV && hasPackVoltage(name)) {
        add('TOO_MUCH_VOLTAGE', { part, pin: name, givenV: packV, maxV }, part !== 'sensor');
      }
    }

    for (const side of SIDES) {
      const part = MOTORS[side];
      const ends = [`${part}.a`, `${part}.b`];
      const chipPin = ends.flatMap(netOf).find((name) => pins[name].maxA !== undefined);
      const isCircuit = ends.every((end) => netOf(end).length > 1) && !joined(ends[0], ends[1]);
      if (chipPin && isCircuit) {
        const neededA = board.signalVoltage / motor.resistance;
        add('MOTOR_ON_CHIP', { motor: side, pin: chipPin, neededA, maxA: pins[chipPin].maxA }, true);
      }
    }

    // Two pins that both push a voltage must not be joined.
    const seen = new Set<string[]>();
    for (const name of names) {
      const net = netOf(name);
      if (seen.has(net)) continue;
      seen.add(net);
      const sources = net.filter((pin) => pins[pin].source);
      if (sources.length > 1) add('OUTPUTS_JOINED', { pins: sources.slice(0, 2) }, true);
    }
  }

  // 2. Power and ground for the chip and the motor driver.
  for (const part of ['chip', 'driver']) {
    if (!onPlus(`${part}.power`)) add('MISSING_POWER', { part }, true);
    if (!onMinus(`${part}.gnd`)) add('MISSING_GROUND', { part }, true);
  }

  // 3. What each motor obeys. An end is null when it is not connected to anything useful.
  const endLevel = (pin: string): MotorEnd => {
    if (onPlus(pin)) return { level: 1 };
    if (onMinus(pin)) return { level: 0 };
    const out = driverOuts.find((name) => joined(name, pin));
    if (!out) return null;
    const signal = signalOf(`driver.${pins[out].input}`);
    return signal ? { signal } : { level: 0, out };
  };
  const drive: Drive = { left: { a: null, b: null }, right: { a: null, b: null } };
  for (const side of SIDES) {
      const part = MOTORS[side];
    const a = endLevel(`${part}.a`);
    const b = endLevel(`${part}.b`);
    drive[side] = { a, b };
    const fault = motorFault(side, a, b, program);
    if (!fault) continue;
    if (fault.code === 'MOTOR_NOT_CONNECTED') fault.params.pin = `${part}.${a ? 'b' : 'a'}`;
    if (joined(`${part}.a`, `${part}.b`)) fault.code = 'MOTOR_ENDS_JOINED';
    add(fault.code, { motor: side, ...fault.params }, false);
  }

  // 4. The sensor and the extras. A robot can still drive without them.
  const works = (part: 'sensor' | 'servo' | 'line', code: string, fitted: boolean, signals: Record<string, string>) => {
    if (!fitted) return false;
    const connected: Record<string, boolean> = {
      [`${part}.power`]: onPlus(`${part}.power`) || joined('chip.3v3', `${part}.power`),
      [`${part}.gnd`]: onMinus(`${part}.gnd`),
    };
    for (const [pin, chipPin] of Object.entries(signals)) {
      // A sensor without this pin does not need the wire.
      if (`${part}.${pin}` in pins) connected[`${part}.${pin}`] = joined(chipPin, `${part}.${pin}`);
    }
    const missing = Object.keys(connected).find((pin) => !connected[pin]);
    if (missing) add(code, { pin: missing }, false);
    return !missing && !faults.some((f) => f.params.part === part);
  };
  const sensorWorks = works('sensor', 'SENSOR_NOT_CONNECTED', robot.sensors.length > 0, { trigger: program.trigger, echo: program.echo });
  const servoWorks = works('servo', 'SERVO_NOT_CONNECTED', Boolean(robot.servo), { signal: 'chip.p9' });
  const lineWorks = works('line', 'LINE_NOT_CONNECTED', Boolean(robot.line), { left: 'chip.p7', right: 'chip.p8' });

  return { ready: !faults.some((f) => f.stopsRun), faults, drive, sensorWorks, servoWorks, lineWorks };
}

function motorFault(
  side: Side, a: MotorEnd, b: MotorEnd, program: Record<ProgramUse, string>,
): { code: string; params: Fault['params'] } | null {
  if (!a || !b) return { code: 'MOTOR_NOT_CONNECTED', params: {} };
  const isFixed = (end: NonNullable<MotorEnd>) => 'level' in end && !end.out;
  if (isFixed(a) || isFixed(b)) return { code: 'MOTOR_BYPASSES_DRIVER', params: {} };

  const forward: ProgramUse = `${side}Forward`;
  const back: ProgramUse = `${side}Back`;
  const [signalA, signalB] = [a, b].map((end) => ('signal' in end ? end.signal : null));
  if (signalA === forward && signalB === back) return null;
  if (signalA === back && signalB === forward) return { code: 'MOTOR_BACKWARDS', params: {} };
  const isOther = (signal: ProgramUse | null) => signal !== null && !signal.startsWith(side);
  if (isOther(signalA) && isOther(signalB)) return { code: 'MOTOR_ON_WRONG_SIDE', params: {} };
  const missing = [forward, back].find((use) => signalA !== use && signalB !== use);
  if (missing && !isOther(signalA) && !isOther(signalB)) return { code: 'SIGNAL_NOT_CONNECTED', params: { pin: program[missing] } };
  return { code: 'MOTOR_SIGNALS_MIXED', params: {} };
}
