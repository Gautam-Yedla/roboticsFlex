// Turns the program's wishes into wheel forces, through the wires, driver, motors and battery.

import { clamp } from './math.js';
import { CORRECT_DRIVE } from './circuit.js';

const RESTART_TIME = 0.5; // s, design value
const MAX_RESTARTS = 3; // then the run ends; it would only repeat

const levelOf = (end, signals) => (end.signal ? signals[end.signal] : end.level);

/** Between -1 (full speed back) and 1 (full speed forward). Null when the motor is not in a circuit. */
function motorPower({ a, b }, signals) {
  return a && b ? levelOf(a, signals) - levelOf(b, signals) : null;
}

/**
 * The electrical side of one run. `electric` comes from describeWiredRobot.
 * The program does not measure the wheels: it sets the power that should give the wanted speed
 * with a fresh battery, so a weak battery or a heavy load makes the robot slower.
 */
export class WiredDrive {
  constructor(robot, circuit) {
    this.robot = robot;
    this.drive = circuit.drive;
    this.batteryV = robot.electric.packV;
    this.lowestV = this.batteryV;
    this.highestA = 0;
    this.restarts = 0;
    this.offFor = 0;
    this.power = { left: 0, right: 0 };
    this.wrong = { left: false, right: false }; // did a motor ever do something other than what the program wanted?
  }

  get chipOn() {
    return this.offFor <= 0;
  }

  get gaveUp() {
    return this.restarts >= MAX_RESTARTS;
  }

  /** What the chip's pins do for a wanted speed and turn. */
  signals({ speed, turn }) {
    const { topSpeed, trackWidth } = this.robot;
    const { resistance, turnVoltage, freeCurrent, wheelRadius, calibratedV } = this.robot.electric;
    const half = (turn * trackWidth) / 2;
    const scale = Math.max(1, Math.abs(speed - half) / topSpeed, Math.abs(speed + half) / topSpeed);
    const power = (wheelSpeed) => {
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
  step(command, forwardSpeed, turn, gripLimit, dt) {
    const { mass, inertia, trackWidth, electric } = this.robot;
    const { packV, packResistance, resistance, turnVoltage, turnForce, freeCurrent, wheelRadius, idleCurrent, minV } = electric;
    const half = trackWidth / 2;

    const signals = this.signals(command);
    const sides = ['left', 'right'];
    const power = sides.map((side) => motorPower(this.drive[side], signals));
    sides.forEach((side, i) => {
      if (power[i] === null || Math.abs(power[i] - motorPower(CORRECT_DRIVE[side], signals)) > 1e-9) this.wrong[side] = true;
      this.power[side] = power[i] === null ? 0 : power[i];
    });
    const spin = [(forwardSpeed - turn * half) / wheelRadius, (forwardSpeed + turn * half) / wheelRadius];

    // The battery's voltage falls as the motors take more current.
    let load = 0;
    let pushBack = 0;
    power.forEach((p, i) => {
      load += ((p || 0) * (p || 0)) / resistance;
      pushBack += ((p || 0) * turnVoltage * spin[i]) / resistance;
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
    const friction = (turnForce * freeCurrent) / wheelRadius;
    let sliding = false;
    const forces = power.map((p, i) => {
      const current = p === null ? 0 : (p * this.batteryV - turnVoltage * spin[i]) / resistance;
      const push = (turnForce * current) / wheelRadius;
      const yaw = (i === 0 ? -1 : 1) * ((inertia * turn) / half);
      const toStop = -(mass * forwardSpeed + yaw) / (2 * dt);
      const force = push + clamp(toStop - push, -friction, friction);
      if (Math.abs(force) > wheelGrip) sliding = true;
      return clamp(force, -wheelGrip, wheelGrip);
    });

    return {
      along: (forces[0] + forces[1]) / mass,
      turn: turn + (((forces[1] - forces[0]) * half) / inertia) * dt,
      sliding,
    };
  }
}
