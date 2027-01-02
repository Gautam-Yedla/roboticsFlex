// Building a workshop robot from parts: what can be chosen, what is still missing, and the result.

import { listPins } from './circuit';
import type { Catalogue, Scene, WiredRobot } from './types';

export type Slot = 'chassis' | 'wheels' | 'motor' | 'board' | 'driver' | 'battery' | 'sensor' | 'caster' | 'servo' | 'line';
/** The parts chosen so far. A robot can be built without a sensor, but not without anything else. */
export type Assembly = Partial<Record<Slot, string>>;

export interface PartChoice { id: string; massKg: number }

const SLOTS: Slot[] = ['chassis', 'wheels', 'motor', 'board', 'driver', 'battery', 'sensor', 'caster', 'servo', 'line'];
const OPTIONAL: Slot[] = ['sensor', 'caster', 'servo', 'line'];
const NEEDED: Slot[] = SLOTS.filter((slot) => !OPTIONAL.includes(slot));

/** Every choice for every slot, in the order a screen should offer them. `massKg` is for all pieces of that choice. */
export function listParts(catalogue: Catalogue): { slot: Slot; choices: PartChoice[] }[] {
  const { workshop } = catalogue;
  const groups: Record<Slot, Record<string, { mass: number }>> = {
    chassis: workshop.chassis, wheels: workshop.wheels, motor: workshop.motor, board: workshop.board,
    driver: workshop.driver, battery: workshop.battery, sensor: workshop.sensors, caster: workshop.caster, servo: workshop.servo, line: workshop.line,
  };
  return SLOTS.map((slot) => ({
    slot,
    // There are two motors. A four-wheel chassis doubles the motors and wheels.
    choices: Object.entries(groups[slot]).map(([id, part]) => ({ id, massKg: slot === 'motor' ? 2 * part.mass : part.mass })),
  }));
}

export function missingParts(assembly: Assembly): Slot[] {
  return NEEDED.filter((slot) => !assembly[slot]);
}

export function assemblyOf(robot: WiredRobot): Assembly {
  const { chassis, wheels, motor, board, driver, battery, sensors } = robot;
  const { caster, servo, line } = robot;
  return {
    chassis, wheels, motor, board, driver, battery, sensor: sensors[0],
    ...(caster ? { caster } : {}), ...(servo ? { servo } : {}), ...(line ? { line } : {}),
  };
}

/**
 * Puts the chosen parts into a scene. Returns null while a needed part is missing.
 * Wires are kept if both of their pins are still there.
 */
export function assembleScene(scene: Scene, assembly: Assembly, catalogue: Catalogue): Scene | null {
  if (missingParts(assembly).length > 0) return null;
  const { chassis, wheels, motor, board, driver, battery, sensor } = assembly as Record<Slot, string>;
  const robot: Omit<WiredRobot, 'wires'> = {
    body: 'wheels', chassis, wheels, motor, board, driver, battery,
    sensors: sensor ? [sensor] : [],
    load: scene.robot.load,
  };
  const frame = catalogue.workshop.chassis[chassis];
  const { caster, servo, line } = assembly;
  // The ball is the usual caster and is not written down.
  if (caster && caster !== 'ball' && !frame.motorsPerSide && !frame.tracked) robot.caster = caster;
  if (servo) robot.servo = servo;
  if (line) robot.line = line;
  // Moved parts stay where they were put, unless the chassis under them changed.
  if (scene.robot.mounts && scene.robot.chassis === chassis) {
    const { sensor: mountedSensor, ...others } = scene.robot.mounts;
    // A servo, or a sensor that already looks three ways, cannot also be turned.
    const fixed = servo || (sensor && catalogue.workshop.sensors[sensor].directions.length > 1);
    const kept = mountedSensor && fixed ? { forward: mountedSensor.forward, left: mountedSensor.left } : mountedSensor;
    const mounts = sensor && kept ? { ...others, sensor: kept } : others;
    if (Object.keys(mounts).length > 0) robot.mounts = structuredClone(mounts);
  }
  const pins = listPins(robot, catalogue.workshop);
  const wires = 'wires' in scene.robot ? scene.robot.wires.filter(([a, b]) => a in pins && b in pins) : [];
  return { ...structuredClone(scene), v: 2, robot: { ...robot, wires: structuredClone(wires) } };
}
