// Where the movable parts sit on the chassis. Chassis, wheels and motors are fixed: the axle sets them.
//
// Places are metres from the middle of the chassis, forward and to the left. A scene only stores the parts
// that were moved, so robots built before parts could move behave exactly as they did.

import { PI } from './math';
import type { Chassis, Mount, MountedPart, Robot } from './types';

export const MOUNTED_PARTS: MountedPart[] = ['battery', 'board', 'driver', 'sensor'];

/** Usual place and drawn size of each part, as shares of the chassis length. DESIGN values, not measured. */
const SHAPE: Record<MountedPart, { at: number; length: number; width: number }> = {
  battery: { at: -0.3, length: 0.325, width: 0.34 },
  board: { at: 0.03, length: 0.27, width: 0.13 },
  driver: { at: 0.32, length: 0.17, width: 0.215 },
  sensor: { at: 0.5, length: 0.08, width: 0.27 },
};

const QUARTER = PI / 2;
/** How many quarter turns a part is turned. */
export const quarters = (turn = 0): number => Math.floor(turn / QUARTER + 0.5);

export const defaultMount = (chassis: Chassis, part: MountedPart): Mount => ({ forward: SHAPE[part].at * chassis.length, left: 0 });

export const mountOf = (robot: Robot, chassis: Chassis, part: MountedPart): Mount => robot.mounts?.[part] ?? defaultMount(chassis, part);

/** Length (front to back) and width of a part as it is turned. */
export function footprint(chassis: Chassis, part: MountedPart, turn = 0): { length: number; width: number } {
  const length = SHAPE[part].length * chassis.length;
  const width = SHAPE[part].width * chassis.length;
  return quarters(turn) % 2 ? { length: width, width: length } : { length, width };
}

/** How far from the middle a part's own middle may go. The sensor may sit right on an edge. */
export function mountLimits(chassis: Chassis, part: MountedPart, turn = 0): { forward: number; left: number } {
  if (part === 'sensor') return { forward: chassis.length / 2, left: chassis.width / 2 };
  const size = footprint(chassis, part, turn);
  return { forward: (chassis.length - size.length) / 2, left: (chassis.width - size.width) / 2 };
}

/** The parts of this robot that can be moved. A ready-made robot has no separate controller or driver. */
export function movableParts(robot: Robot): MountedPart[] {
  return MOUNTED_PARTS.filter((part) =>
    (part !== 'sensor' || robot.sensors.length > 0) && ('wires' in robot || part === 'battery' || part === 'sensor'));
}

/** Would `part` at `mount` sit on top of another part on the deck? The sensor hangs on the front and is left out. */
export function overlaps(robot: Robot, chassis: Chassis, part: MountedPart, mount: Mount): boolean {
  if (part === 'sensor') return false;
  const size = footprint(chassis, part, mount.turn);
  return movableParts(robot).some((other) => {
    if (other === part || other === 'sensor') return false;
    const at = mountOf(robot, chassis, other);
    const own = footprint(chassis, other, at.turn);
    return Math.abs(at.forward - mount.forward) < (own.length + size.length) / 2 - 1e-6
      && Math.abs(at.left - mount.left) < (own.width + size.width) / 2 - 1e-6;
  });
}

/** Mass times distance moved from the usual places, which shifts the balance point. */
export function mountShift(robot: Robot, chassis: Chassis, masses: Partial<Record<MountedPart, number>>): { forward: number; left: number } {
  const shift = { forward: 0, left: 0 };
  for (const part of movableParts(robot)) {
    const at = robot.mounts?.[part];
    const mass = masses[part];
    if (!at || !mass) continue;
    shift.forward += mass * (at.forward - defaultMount(chassis, part).forward);
    shift.left += mass * at.left;
  }
  return shift;
}
