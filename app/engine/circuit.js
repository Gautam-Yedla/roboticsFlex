// Follows the user's wires: what has power, what would be damaged, and what each motor obeys.
// It knows connections, voltage and direction only. It is not a full electrical simulation.

/** What a motor obeys when its two ends are wired as the program expects. */
export const CORRECT_DRIVE = {
  left: { a: { signal: 'leftForward' }, b: { signal: 'leftBack' } },
  right: { a: { signal: 'rightForward' }, b: { signal: 'rightBack' } },
};

const MOTORS = { left: 'motorLeft', right: 'motorRight' };

/** Every connection point on this robot, as { 'part.pin': details }. */
export function listPins(robot, workshop) {
  const parts = {
    battery: workshop.battery[robot.battery],
    chip: workshop.board[robot.board],
    driver: workshop.driver[robot.driver],
    motorLeft: workshop.motor[robot.motor],
    motorRight: workshop.motor[robot.motor],
  };
  if (robot.sensors.length > 0) parts.sensor = workshop.sensors[robot.sensors[0]];
  const pins = {};
  for (const [part, { pins: own }] of Object.entries(parts)) {
    for (const [pin, details] of Object.entries(own)) pins[`${part}.${pin}`] = { part, ...details };
  }
  return pins;
}

/** Groups pins that are joined by wires. Returns a function that gives the group of a pin. */
function joinPins(names, wires) {
  const group = new Map(names.map((name) => [name, [name]]));
  for (const [from, to] of wires) {
    const a = group.get(from);
    const b = group.get(to);
    if (a === b) continue;
    const joined = [...a, ...b];
    for (const name of joined) group.set(name, joined);
  }
  return (name) => group.get(name) || [];
}

/** Checks the wiring. `faults` is in order of importance; `stopsRun` faults keep the robot from starting. */
export function readCircuit(robot, workshop) {
  const pins = listPins(robot, workshop);
  const names = Object.keys(pins);
  const netOf = joinPins(names, robot.wires);
  const joined = (a, b) => netOf(a).includes(b);
  const onPlus = (pin) => joined('battery.plus', pin);
  const onMinus = (pin) => joined('battery.minus', pin);

  const packV = workshop.battery[robot.battery].voltage;
  const board = workshop.board[robot.board];
  const motor = workshop.motor[robot.motor];
  const program = Object.fromEntries(Object.entries(board.program).map(([use, pin]) => [use, `chip.${pin}`]));
  const signalOf = (pin) => ['leftForward', 'leftBack', 'rightForward', 'rightBack'].find((use) => joined(program[use], pin));
  const driverOuts = names.filter((name) => pins[name].input);

  const faults = [];
  const add = (code, params, stopsRun) => faults.push({ code, params, stopsRun });

  // 1. Dangerous: the power check refuses to switch on.
  if (onPlus('battery.minus')) add('SHORT_CIRCUIT', {}, true);
  else {
    const backwards = ['chip', 'driver', 'sensor'].filter((part) => onPlus(`${part}.gnd`) && onMinus(`${part}.power`));
    if (backwards.length > 0) {
      const all = backwards.includes('chip') && backwards.includes('driver');
      add('POWER_BACKWARDS', { part: all ? 'battery' : backwards[0], voltageV: packV }, true);
    }

    // The driver passes the battery's voltage on to its outputs.
    const hasPackVoltage = (pin) => onPlus(pin) || driverOuts.some((out) => joined(out, pin));
    for (const name of names) {
      const { part, maxV } = pins[name];
      if (maxV !== undefined && packV > maxV && hasPackVoltage(name)) {
        add('TOO_MUCH_VOLTAGE', { part, pin: name, givenV: packV, maxV }, part !== 'sensor');
      }
    }

    for (const [side, part] of Object.entries(MOTORS)) {
      const ends = [`${part}.a`, `${part}.b`];
      const chipPin = ends.flatMap(netOf).find((name) => pins[name].maxA !== undefined);
      const isCircuit = ends.every((end) => netOf(end).length > 1) && !joined(ends[0], ends[1]);
      if (chipPin && isCircuit) {
        const neededA = board.signalVoltage / motor.resistance;
        add('MOTOR_ON_CHIP', { motor: side, pin: chipPin, neededA, maxA: pins[chipPin].maxA }, true);
      }
    }

    // Two pins that both push a voltage must not be joined.
    const seen = new Set();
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
  const endLevel = (pin) => {
    if (onPlus(pin)) return { level: 1 };
    if (onMinus(pin)) return { level: 0 };
    const out = driverOuts.find((name) => joined(name, pin));
    if (!out) return null;
    const signal = signalOf(`driver.${pins[out].input}`);
    return signal ? { signal } : { level: 0, out };
  };
  const drive = {};
  for (const [side, part] of Object.entries(MOTORS)) {
    const a = endLevel(`${part}.a`);
    const b = endLevel(`${part}.b`);
    drive[side] = { a, b };
    const fault = motorFault(side, a, b, program);
    if (!fault) continue;
    if (fault.code === 'MOTOR_NOT_CONNECTED') fault.params.pin = `${part}.${a ? 'b' : 'a'}`;
    if (joined(`${part}.a`, `${part}.b`)) fault.code = 'MOTOR_ENDS_JOINED';
    add(fault.code, { motor: side, ...fault.params }, false);
  }

  // 4. The sensor. A robot can still drive without it.
  let sensorWorks = robot.sensors.length > 0;
  if (sensorWorks) {
    const connected = {
      'sensor.power': onPlus('sensor.power') || joined('chip.3v3', 'sensor.power'),
      'sensor.gnd': onMinus('sensor.gnd'),
      'sensor.trigger': joined(program.trigger, 'sensor.trigger'),
      'sensor.echo': joined(program.echo, 'sensor.echo'),
    };
    const missing = Object.keys(connected).find((pin) => !connected[pin]);
    if (missing) add('SENSOR_NOT_CONNECTED', { pin: missing }, false);
    sensorWorks = !missing && !faults.some((f) => f.params.part === 'sensor');
  }

  return { ready: !faults.some((f) => f.stopsRun), faults, drive, sensorWorks };
}

function motorFault(side, a, b, program) {
  if (!a || !b) return { code: 'MOTOR_NOT_CONNECTED', params: {} };
  const isFixed = (end) => !end.signal && !end.out;
  if (isFixed(a) || isFixed(b)) return { code: 'MOTOR_BYPASSES_DRIVER', params: {} };

  const forward = `${side}Forward`;
  const back = `${side}Back`;
  if (a.signal === forward && b.signal === back) return null;
  if (a.signal === back && b.signal === forward) return { code: 'MOTOR_BACKWARDS', params: {} };
  const isOther = (end) => end.signal !== undefined && !end.signal.startsWith(side);
  if (isOther(a) && isOther(b)) return { code: 'MOTOR_ON_WRONG_SIDE', params: {} };
  const missing = [forward, back].find((use) => a.signal !== use && b.signal !== use);
  if (missing && !isOther(a) && !isOther(b)) return { code: 'SIGNAL_NOT_CONNECTED', params: { pin: program[missing] } };
  return { code: 'MOTOR_SIGNALS_MIXED', params: {} };
}
