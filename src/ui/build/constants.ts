import type { Slot } from '../../engine/index';
import type { BuildView } from '../../scene3d/BuildViewport';

export const SLOT_ORDER: Slot[] = ['chassis', 'motor', 'wheels', 'board', 'driver', 'battery', 'sensor', 'caster', 'servo', 'line'];

/** The slots of a ready-made robot, which has no separate controller or driver. */
export const READY_SLOTS: Slot[] = ['chassis', 'motor', 'wheels', 'battery', 'sensor'];

export type Category = 'all' | 'chassis' | 'motion' | 'sensors' | 'control' | 'power';
export const CATEGORIES: Category[] = ['all', 'chassis', 'motion', 'sensors', 'control', 'power'];

export const SLOT_CATEGORY: Record<Slot, Category> = {
  chassis: 'chassis', wheels: 'motion', motor: 'motion', board: 'control', driver: 'control', battery: 'power', sensor: 'sensors',
  caster: 'motion', servo: 'motion', line: 'sensors',
};

export const QUANTITY: Record<Slot, number> = { chassis: 1, wheels: 2, motor: 2, board: 1, driver: 1, battery: 1, sensor: 1, caster: 1, servo: 1, line: 1 };

export const VIEWS: BuildView[] = ['persp', 'top', 'front', 'side'];

export const CUBE_VIEWS: Exclude<BuildView, 'persp'>[] = ['top', 'front', 'side'];

export const DEFAULT_LOAD = { mass: 2, length: 0.25, width: 0.25, height: 0.25, base: 0, forward: 0 };

export type MountPreset = 'usual' | 'front' | 'middle' | 'back' | 'left' | 'right';

/** Named spots, as shares of how far forward and left a part may go. */
export const MOUNT_PRESETS: Record<Exclude<MountPreset, 'usual'>, [number, number]> = {
  front: [1, 0], middle: [0, 0], back: [-1, 0], left: [0, 1], right: [0, -1],
};
export const PRESET_NAMES: MountPreset[] = ['usual', 'front', 'middle', 'back', 'left', 'right'];
