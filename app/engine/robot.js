// Turns a list of parts into behaviour: mass, balance, speed and braking.

/** Size, mass and balance. The other parts are treated as part of the chassis block. */
function describeBody(chassis, baseMass, load, gravity) {
  const loadMass = load ? load.mass : 0;
  const mass = baseMass + loadMass;
  const loadHeight = load ? chassis.deckHeight + load.base + load.height / 2 : 0;
  const balanceHeight = (baseMass * chassis.balanceHeight + loadMass * loadHeight) / mass;
  const balanceForward = load ? (loadMass * load.forward) / mass : 0;

  const rects = [{ front: chassis.length / 2, back: -chassis.length / 2, half: chassis.width / 2, part: 'chassis' }];
  if (load) {
    rects.push({ front: load.forward + load.length / 2, back: load.forward - load.length / 2, half: load.width / 2, part: 'load' });
  }

  const support = {
    front: chassis.wheelBase / 2 - balanceForward,
    back: chassis.wheelBase / 2 + balanceForward,
    side: chassis.trackWidth / 2,
  };
  const limit = (distance) => (gravity * distance) / balanceHeight;

  return {
    mass,
    balanceHeight,
    balanceForward,
    trackWidth: chassis.trackWidth,
    width: 2 * Math.max(...rects.map((r) => r.half)),
    chassisWidth: chassis.width,
    front: Math.max(...rects.map((r) => r.front)),
    back: Math.min(...rects.map((r) => r.back)),
    rects,
    support,
    // The hardest the robot can brake, speed up or turn (m/s²) before it tips.
    tipLimits: { braking: limit(support.front), startingUp: limit(support.back), turning: limit(support.side) },
    fallsOver: support.front <= 0 || support.back <= 0,
  };
}

/** `gravity` is needed for the tipping limits. */
export function describeRobot(robot, catalogue, gravity) {
  if (robot.wires) return describeWiredRobot(robot, catalogue.workshop, gravity);

  const chassis = catalogue.chassis[robot.chassis];
  const wheels = catalogue.wheels[robot.wheels];
  const motor = catalogue.motor[robot.motor];
  const battery = catalogue.battery[robot.battery];
  const body = describeBody(chassis, chassis.mass + wheels.mass + motor.mass + battery.mass, robot.load, gravity);
  return {
    ...body,
    topSpeed: motor.turnRate * wheels.radius,
    maxDrive: motor.driveTorque / wheels.radius / body.mass,
    maxBrake: motor.brakeTorque / wheels.radius / body.mass,
    sensorRange: robot.sensors.length > 0 ? catalogue.sensors[robot.sensors[0]].range : 0,
    sensorDirections: robot.sensors.length > 0 ? ['front', 'left', 'right'] : [],
  };
}

/** A robot with separate motors. Speeds and forces are those of correct wiring and a fresh battery. */
function describeWiredRobot(robot, workshop, gravity) {
  const [chassis, wheels, motor, battery, board, driver] = ['chassis', 'wheels', 'motor', 'battery', 'board', 'driver'].map(
    (kind) => workshop[kind][robot[kind]],
  );
  const sensor = robot.sensors.length > 0 ? workshop.sensors[robot.sensors[0]] : null;
  const baseMass =
    chassis.mass + wheels.mass + 2 * motor.mass + battery.mass + board.mass + driver.mass + (sensor ? sensor.mass : 0);
  const body = describeBody(chassis, baseMass, robot.load, gravity);

  // Resistance to turning on the spot: chassis and load as evenly filled boxes.
  const spinResistance = (mass, length, width, offset) => mass * ((length * length + width * width) / 12 + offset * offset);
  const { load } = robot;
  const inertia =
    spinResistance(baseMass, chassis.length, chassis.width, 0) +
    (load ? spinResistance(load.mass, load.length, load.width, load.forward) : 0);

  const resistance = motor.resistance + driver.resistance;
  const turnVoltage = (motor.voltage - motor.freeCurrent * motor.resistance) / motor.freeSpeed; // volts per rad/s
  const turnForce = motor.stallTorque / (motor.stallCurrent - motor.freeCurrent); // newton metres per ampere
  const wheelSpeed = (board.calibratedV - motor.freeCurrent * resistance) / turnVoltage;
  const push = (amps) => (2 * turnForce * amps) / wheels.radius / body.mass;

  return {
    ...body,
    topSpeed: wheelSpeed * wheels.radius,
    maxDrive: push(board.calibratedV / resistance - motor.freeCurrent),
    maxBrake: push((turnVoltage * wheelSpeed) / resistance + motor.freeCurrent),
    sensorRange: sensor ? sensor.range : 0,
    sensorDirections: sensor ? sensor.directions : [],
    inertia,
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
    },
  };
}

/** Warnings for the robot builder. Returns codes with numbers, never sentences. */
export function checkRobot(robot, catalogue, gravity, surface = 'dry') {
  const info = describeRobot(robot, catalogue, gravity);
  const warnings = [];
  const hardestBraking = Math.min(info.maxBrake, catalogue.surfaces[surface].grip * gravity);
  if (info.fallsOver) {
    warnings.push({ code: 'FALLS_OVER_STANDING', params: { balanceForwardM: info.balanceForward } });
  } else if (hardestBraking > info.tipLimits.braking) {
    warnings.push({
      code: 'TIPS_WHEN_BRAKING',
      params: { brakingMs2: hardestBraking, tipsAtMs2: info.tipLimits.braking, balanceHeightM: info.balanceHeight },
    });
  }
  return { info, warnings };
}
