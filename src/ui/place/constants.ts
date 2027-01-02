export const ENVIRONMENTS = ['emptyRoom', 'kitchen', 'hospital', 'library'] as const;
export type Environment = (typeof ENVIRONMENTS)[number];

export const ENVIRONMENT_PACKS: Record<Environment, string> = {
  emptyRoom: 'empty-room', kitchen: 'kitchen', hospital: 'hospital', library: 'library',
};

/** Facing choices, as angles in radians. */
export const FACINGS = [
  { key: 'right', dir: 0 },
  { key: 'up', dir: 1.5707963267948966 },
  { key: 'left', dir: 3.141592653589793 },
  { key: 'down', dir: -1.5707963267948966 },
] as const;

export const SNAP_STEPS = [0.1, 0.25, 0.5];
export const DEFAULT_ROBOT_SIZE = { length: 0.4, width: 0.36 };
