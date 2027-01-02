// Turns the program's wishes into wheel forces, through the wires, driver, motors and battery.

import { clamp } from './math';
import { CORRECT_DRIVE } from './circuit';
import type { Circuit, Command, Drive, Electric, MotorEnd, ProgramUse, RobotInfo, Side } from './types';

type Signals = Partial<Record<ProgramUse, number>>;

const RESTART_TIME = 0.5; // s, design value
const MAX_RESTARTS = 3; // then the run ends; it would only repeat

const SIDES: Side[] = ['left', 'right'];
const levelOf = (end: NonNullable<MotorEnd>, signals: Signals) => ('signal' in end ? signals[end.signal] || 0 : end.level);

/** Between -1 (full speed back) and 1 (full speed forward). Null when the motor is not in a circuit. */
function motorPower({ a, b }: Drive[Side], signals: Signals): number | null {
  return a && b ? levelOf(a, signals) - levelOf(b, signals) : null;
}

/**
 * The electrical side of one run. `electric` comes from describeRobot.
 * The program does not measure the wheels: it sets the power that should give the wanted speed
 * with a fresh battery, so a weak battery or a heavy load makes the robot slower.
 */
export class WiredDrive {
  batteryV: number;
  lowestV: number;
  highestA = 0;
  restarts = 0;
  power = { left: 0, right: 0 };
  /** Did a motor ever do something other than what the program wanted? */
  wrong = { left: false, right: false };
  private offFor = 0;
  private drive: Drive;

  constructor(private robot: RobotInfo, private electric: Electric, circuit: Circuit) {
    this.drive = circuit.drive;
    this.batteryV = electric.packV;
    this.lowestV = this.batteryV;
  }

  get chipOn() {
    return this.offFor <= 0;
  }

  get gaveUp() {
    return this.restarts >= MAX_RESTARTS;
  }

  /** What the chip's pins do for a wanted speed and turn. */
  private signals({ speed, turn }: Command): Signals {
    const { topSpeed, trackWidth } = this.robot;
    const { resistance, turnVoltage, freeCurrent, wheelRadius, calibratedV } = this.electric;
    const half = (turn * trackWidth) / 2;
    const scale = Math.max(1, Math.abs(speed - half) / topSpeed, Math.abs(speed + half) / topSpeed);
    const power = (wheelSpeed: number) => {
      const size = Math.abs(wheelSpeed / scale);
      if (!this.chipOn || size < 1e-9) return 0;
      const volts = (turnVoltage * size) / wheelRadius + freeCurrent * resistance;
      return Math.min(1, volts / calibratedV) * (wheelSpeed < 0 ? -1 : 1);
    };
    const left = power(speed - half);
    const right = power(speed + half);
    return {
      leftForward: Math.max(left, 0),
      leftBack: Math.max(-left, 0),
      rightForward: Math.max(right, 0),
      rightBack: Math.max(-right, 0),
    };
  }

  /** One step. Returns the forward push (m/s²) and the new turning speed. */
  step(command: Command, forwardSpeed: number, turn: number, gripLimit: number, dt: number, pullForward = 0) {
    const { mass, inertia, trackWidth } = this.robot;
    const { packV, packResistance, resistance, turnVoltage, turnForce, freeCurrent, wheelRadius, idleCurrent, minV } = this.electric;
    const motors = this.electric.motors ?? 1;
    const half = trackWidth / 2;

    const signals = this.signals(command);
    const power = SIDES.map((side) => motorPower(this.drive[side], signals));
    SIDES.forEach((side, i) => {
      const actual = power[i];
      const intended = motorPower(CORRECT_DRIVE[side], signals) || 0;
      if (actual === null || Math.abs(actual - intended) > 1e-9) this.wrong[side] = true;
      this.power[side] = actual || 0;
    });
    const spin = [(forwardSpeed - turn * half) / wheelRadius, (forwardSpeed + turn * half) / wheelRadius];

    // The battery's voltage falls as the motors take more current.
    let load = 0;
    let pushBack = 0;
    power.forEach((p, i) => {
      load += motors * (((p || 0) * (p || 0)) / resistance);
      pushBack += motors * (((p || 0) * turnVoltage * spin[i]) / resistance);
    });
    this.batteryV = Math.min(packV, (packV - packResistance * (idleCurrent - pushBack)) / (1 + packResistance * load));
    this.lowestV = Math.min(this.lowestV, this.batteryV);
    this.highestA = Math.max(this.highestA, (packV - this.batteryV) / packResistance);
    if (!this.chipOn) this.offFor -= dt;
    else if (this.batteryV < minV) {
      this.restarts += 1;
      this.offFor = RESTART_TIME;
    }

    // Push from each motor, then friction inside the gearbox, which can only slow a wheel down.
    const wheelGrip = (gripLimit * mass) / 2;
    const friction = motors * ((turnForce * freeCurrent) / wheelRadius);
    let sliding = false;
    let holding = true;
    const forces = power.map((p, i) => {
      const current = p === null ? 0 : (p * this.batteryV - turnVoltage * spin[i]) / resistance;
      const push = motors * ((turnForce * current) / wheelRadius);
      const yaw = (i === 0 ? -1 : 1) * ((inertia * turn) / half);
      // Holding still on a slope also means holding against its pull.
      const toStop = -(mass * forwardSpeed + yaw) / (2 * dt) - (mass * pullForward) / 2;
      const force = push + clamp(toStop - push, -friction, friction);
      if (Math.abs(toStop - push) > friction) holding = false;
      if (Math.abs(force) > wheelGrip) sliding = true;
      return clamp(force, -wheelGrip, wheelGrip);
    });

    let nextTurn = turn + (((forces[1] - forces[0]) * half) / inertia) * dt;
    const { scrub, wheelBase } = this.robot;
    if (scrub) {
      // Wheels or tracks dragged sideways resist turning. The drag can stop a turn but never reverse it.
      const drag = ((scrub * mass * Math.min(gripLimit, 9.81) * wheelBase) / 4 / inertia) * dt;
      nextTurn = nextTurn > 0 ? Math.max(0, nextTurn - drag) : Math.min(0, nextTurn + drag);
    }

    return {
      along: (forces[0] + forces[1]) / mass,
      turn: nextTurn,
      sliding,
      /** True when friction alone holds both wheels still. */
      holding,
    };
  }
}
