// Turns a list of parts into behaviour: mass, balance, speed and braking.

import { mountShift, quarters } from './mounts';
import { isWired } from './types';
import type { Block, Catalogue, Chassis, Direction, Load, Rect, Robot, RobotInfo, Warning, WiredRobot, Workshop } from './types';

/** Resistance of an evenly filled box to spinning about its own middle. */
const boxInertia = (mass: number, a: number, b: number) => (mass * (a * a + b * b)) / 12;

type Body = Omit<RobotInfo,
  'topSpeed' | 'maxDrive' | 'maxBrake' | 'sensorRange' | 'sensorDirections' | 'sensorMount' | 'sensorFar' | 'scrub' | 'grip' | 'servo' | 'line' | 'electric'>;

/** Size, mass and balance. All parts except the load are treated as one block with the chassis. */
function describeBody(
  chassis: Chassis, wheelRadius: number, baseMass: number, load: Load | null, gravity: number,
  shift: { forward: number; left: number },
): Body {
  const loadMass = load ? load.mass : 0;
  const mass = baseMass + loadMass;
  const loadHeight = load ? chassis.deckHeight + load.base + load.height / 2 : 0;
  const balanceHeight = (baseMass * chassis.balanceHeight + loadMass * loadHeight) / mass;
  const balanceForward = (shift.forward + (load ? loadMass * load.forward : 0)) / mass;
  const balanceLeft = shift.left / mass;

  const bodyHeight = chassis.deckHeight - chassis.clearance;
  const blocks: Block[] = [{
    part: 'chassis', length: chassis.length, width: chassis.width, height: bodyHeight, forward: 0,
    z: chassis.clearance + bodyHeight / 2, mass: baseMass, balanceHeight: chassis.balanceHeight,
    offForward: shift.forward / baseMass, offLeft: shift.left / baseMass,
  }];
  const rects: Rect[] = [{ front: chassis.length / 2, back: -chassis.length / 2, half: chassis.width / 2, part: 'chassis' }];
  if (load) {
    blocks.push({
      part: 'load', length: load.length, width: load.width, height: load.height, forward: load.forward,
      z: loadHeight, mass: load.mass, balanceHeight: loadHeight,
    });
    rects.push({ front: load.forward + load.length / 2, back: load.forward - load.length / 2, half: load.width / 2, part: 'load' });
  }
  let inertia = 0;
  let rockInertia = 0;
  let rollInertia = 0;
  for (const b of blocks) {
    const ahead = b.forward + (b.offForward ?? 0) - balanceForward;
    const aside = (b.offLeft ?? 0) - balanceLeft;
    const above = b.balanceHeight - balanceHeight;
    inertia += boxInertia(b.mass, b.length, b.width) + b.mass * ahead * ahead;
    rockInertia += boxInertia(b.mass, b.length, b.height) + b.mass * (ahead * ahead + above * above);
    rollInertia += boxInertia(b.mass, b.width, b.height) + b.mass * above * above;
    inertia += b.mass * aside * aside;
    rollInertia += b.mass * aside * aside;
  }

  const support = {
    front: chassis.wheelBase / 2 - balanceForward,
    back: chassis.wheelBase / 2 + balanceForward,
    side: chassis.trackWidth / 2,
  };
  const limit = (distance: number) => (gravity * distance) / balanceHeight;
  return {
    mass,
    balanceHeight,
    balanceForward,
    balanceLeft,
    inertia,
    rockInertia,
    rollInertia,
    trackWidth: chassis.trackWidth,
    wheelBase: chassis.wheelBase,
    wheelRadius,
    width: 2 * Math.max(...rects.map((r) => r.half)),
    chassisWidth: chassis.width,
    front: Math.max(...rects.map((r) => r.front)),
    back: Math.min(...rects.map((r) => r.back)),
    rects,
    blocks,
    support,
    // The hardest the robot can brake, speed up or turn (m/s²) before wheels start to lift.
    tipLimits: { braking: limit(support.front), startingUp: limit(support.back), turning: limit(support.side - Math.abs(balanceLeft)) },
    fallsOver: support.front <= 0 || support.back <= 0 || support.side <= Math.abs(balanceLeft),
  };
}

/** `gravity` is needed for the tipping limits. */
export function describeRobot(robot: Robot, catalogue: Catalogue, gravity: number): RobotInfo {
  if (isWired(robot)) return describeWiredRobot(robot, catalogue.workshop, gravity);

  const chassis = catalogue.chassis[robot.chassis];
  const wheels = catalogue.wheels[robot.wheels];
  const motor = catalogue.motor[robot.motor];
  const sensor = robot.sensors.length > 0 ? catalogue.sensors[robot.sensors[0]] : null;
  const baseMass = chassis.mass + wheels.mass + motor.mass + catalogue.battery[robot.battery].mass;
  const shift = mountShift(robot, chassis, { battery: catalogue.battery[robot.battery].mass });
  const body = describeBody(chassis, wheels.radius, baseMass, robot.load, gravity, shift);
  return {
    ...body,
    sensorMount: sensor ? robot.mounts?.sensor : undefined,
    topSpeed: motor.turnRate * wheels.radius,
    maxDrive: motor.driveTorque / wheels.radius / body.mass,
    maxBrake: motor.brakeTorque / wheels.radius / body.mass,
    sensorRange: sensor ? sensor.range : 0,
    sensorDirections: sensor ? sensor.directions : [],
    electric: null,
  };
}

/** A robot with separate motors. Speeds and forces are those of correct wiring and a fresh battery. */
function describeWiredRobot(robot: WiredRobot, workshop: Workshop, gravity: number): RobotInfo {
  const chassis = workshop.chassis[robot.chassis];
  const wheels = workshop.wheels[robot.wheels];
  const motor = workshop.motor[robot.motor];
  const battery = workshop.battery[robot.battery];
  const board = workshop.board[robot.board];
  const driver = workshop.driver[robot.driver];
  const sensor = robot.sensors.length > 0 ? workshop.sensors[robot.sensors[0]] : null;
  const perSide = chassis.motorsPerSide ?? 1;
  const caster = robot.caster ? workshop.caster[robot.caster] : null;
  const servo = robot.servo ? workshop.servo[robot.servo] : null;
  const line = robot.line ? workshop.line[robot.line] : null;
  const baseMass =
    chassis.mass + perSide * wheels.mass + 2 * perSide * motor.mass + battery.mass + board.mass + driver.mass + (sensor ? sensor.mass : 0)
    + (caster ? caster.mass : 0) + (servo ? servo.mass : 0) + (line ? line.mass : 0);
  const scrub = (chassis.scrub ?? 0) + (caster ? caster.scrub : 0);
  const shift = mountShift(robot, chassis, {
    battery: battery.mass, board: board.mass, driver: driver.mass, sensor: sensor?.mass,
  });
  const body = describeBody(chassis, wheels.radius, baseMass, robot.load, gravity, shift);
  // A turned sensor looks to that side instead.
  const turned = quarters(robot.mounts?.sensor?.turn);
  const facing: Direction[] | null = servo ? ['front', 'left', 'right'] : turned ? [turned > 0 ? 'left' : 'right'] : null;

  // Motors on one side share a driver channel, so its resistance counts once for each of them.
  const resistance = motor.resistance + perSide * driver.resistance;
  const turnVoltage = (motor.voltage - motor.freeCurrent * motor.resistance) / motor.freeSpeed; // volts per rad/s
  const turnForce = motor.stallTorque / (motor.stallCurrent - motor.freeCurrent); // newton metres per ampere
  const wheelSpeed = (board.calibratedV - motor.freeCurrent * resistance) / turnVoltage;
  const push = (amps: number) => (2 * perSide * turnForce * amps) / wheels.radius / body.mass;

  return {
    ...body,
    topSpeed: wheelSpeed * wheels.radius,
    maxDrive: push(board.calibratedV / resistance - motor.freeCurrent),
    maxBrake: push((turnVoltage * wheelSpeed) / resistance + motor.freeCurrent),
    sensorRange: sensor ? sensor.range : 0,
    sensorDirections: sensor ? facing ?? sensor.directions : [],
    sensorMount: sensor ? robot.mounts?.sensor : undefined,
    sensorFar: sensor?.far,
    ...(scrub > 0 ? { scrub } : {}),
    ...(chassis.grip ? { grip: chassis.grip } : {}),
    ...(servo ? { servo: true } : {}),
    ...(line ? { line: true } : {}),
    electric: {
      packV: battery.voltage,
      packResistance: battery.resistance,
      resistance,
      turnVoltage,
      turnForce,
      freeCurrent: motor.freeCurrent,
      wheelRadius: wheels.radius,
      idleCurrent: board.idleCurrent,
      minV: board.minV,
      calibratedV: board.calibratedV,
      ...(perSide > 1 ? { motors: perSide } : {}),
    },
  };
}

/** Warnings for the robot builder. Returns codes with numbers, never sentences. */
export function checkRobot(robot: Robot, catalogue: Catalogue, gravity: number, surface: string): { info: RobotInfo; warnings: Warning[] } {
  const info = describeRobot(robot, catalogue, gravity);
  const warnings: Warning[] = [];
  const hardestBraking = Math.min(info.maxBrake, catalogue.surfaces[surface].grip * gravity);
  if (info.fallsOver) {
    warnings.push({ code: 'FALLS_OVER_STANDING', params: { balanceForwardM: info.balanceForward } });
  } else if (hardestBraking > info.tipLimits.braking) {
    warnings.push({
      code: 'LIFTS_WHEN_BRAKING',
      params: { brakingMs2: hardestBraking, tipsAtMs2: info.tipLimits.braking, balanceHeightM: info.balanceHeight },
    });
  }
  return { info, warnings };
}
