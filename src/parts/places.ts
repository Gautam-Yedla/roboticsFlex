// Place packs: ready-made places with a starter robot and rules. Data only, no code.
// Sizes and loads are design values for teaching, not measurements of real places.

import type { Load, ReadyRobot, Rule, Scene } from '../engine/types';

const robot = (chassis: string, load: Load): ReadyRobot => ({
  body: 'wheels', chassis, wheels: 'standard', motor: 'standard', battery: 'standard', sensors: ['distance'], load,
});

const rules = (near: number, speed: number): Rule[] => [
  { when: { type: 'near', dir: 'front', dist: near }, do: { type: 'stop' } },
  { when: { type: 'atGoal' }, do: { type: 'stop' } },
  { when: { type: 'otherwise' }, do: { type: 'goToGoal', speed } },
];

const scene = (picture: number, parts: Pick<Scene, 'robot' | 'place' | 'rules'>): Scene => ({
  format: 'rf-scene', v: 1, engine: '0.2.0', seed: 1, mode: 'run',
  label: { words: [0, 0], number: 0, picture },
  pass: { timeLimit: 60, minGap: 0 },
  ...parts,
});

/** Each starter is set up to fail for a different reason. */
/** A room with nothing in it, to build your own. */
export const blankPlace: Scene['place'] = {
  pack: 'empty-room', gravity: 9.81, surface: 'dry', w: 5, h: 4,
  boxes: [], surfaces: [], people: [], start: { x: 0.8, y: 2, dir: 0 }, goal: { x: 4, y: 2, r: 0.25 },
};

export const starters: Record<'kitchen' | 'hospital' | 'library', Scene> = {
  // Slippery surface: the robot slides into the table.
  kitchen: scene(1, {
    robot: robot('small', { mass: 2, length: 0.2, width: 0.2, height: 0.25, base: 0, forward: 0 }),
    place: {
      pack: 'kitchen', gravity: 9.81, surface: 'dry', w: 5, h: 4,
      boxes: [{ x: 4, y: 1.2, w: 0.8, h: 1.6, kind: 'table' }],
      surfaces: [{ x: 2.8, y: 1, w: 1.2, h: 2, kind: 'soapy' }],
      people: [], start: { x: 0.8, y: 2, dir: 0 }, goal: { x: 3.7, y: 2, r: 0.2 },
    },
    rules: rules(0.3, 1),
  }),

  // Tall load: the robot tips forward when it brakes.
  hospital: scene(2, {
    robot: robot('small', { mass: 10, length: 0.3, width: 0.3, height: 0.4, base: 0.7, forward: 0 }),
    place: {
      pack: 'hospital', gravity: 9.81, surface: 'dry', w: 6, h: 3,
      boxes: [{ x: 5, y: 0.8, w: 0.2, h: 1.4, kind: 'door' }],
      surfaces: [],
      people: [], start: { x: 0.8, y: 1.5, dir: 0 }, goal: { x: 4.45, y: 1.5, r: 0.25 },
    },
    rules: rules(0.5, 1.2),
  }),

  // Narrow gap: the basket is wider than the opening.
  library: scene(3, {
    robot: robot('large', { mass: 3, length: 0.3, width: 0.64, height: 0.25, base: 0, forward: 0 }),
    place: {
      pack: 'library', gravity: 9.81, surface: 'dry', w: 6, h: 4,
      boxes: [
        { x: 2.5, y: 0, w: 1, h: 1.7, kind: 'shelf' },
        { x: 2.5, y: 2.3, w: 1, h: 1.7, kind: 'shelf' },
      ],
      surfaces: [],
      people: [], start: { x: 0.8, y: 2, dir: 0 }, goal: { x: 5, y: 2, r: 0.25 },
    },
    rules: rules(0.3, 0.6),
  }),
};
