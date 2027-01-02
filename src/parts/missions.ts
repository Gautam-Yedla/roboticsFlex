// Missions for the Rules step: a room, a goal and rules to start from. Each starting set fails for a
// reason the learner can see and fix. Data only, no code. All sizes are design values.

import type { Box, Place, ReadyRobot, Rule, Scene } from '../engine/types';
import { blankPlace } from './places';
import { extraGuide, wiringGuide, workshopStarters } from './workshop';

export const MISSIONS = ['avoid', 'target', 'line', 'explore', 'wall'] as const;
export type Mission = (typeof MISSIONS)[number];

const arrived: Rule = { when: { type: 'atGoal' }, do: { type: 'stop' } };
const box = (kind: string, x: number, y: number, w: number, h: number) => ({ x, y, w, h, kind });

const room = (place: Partial<Place>): Place => ({ ...structuredClone(blankPlace), ...place });

const ready = (place: Place, rules: Rule[]): Scene => {
  const robot: ReadyRobot = { body: 'wheels', chassis: 'small', wheels: 'standard', motor: 'standard', battery: 'standard', sensors: ['distance'], load: null };
  return {
    format: 'rf-scene', v: 1, engine: '0.2.0', seed: 1, mode: 'run', label: { words: [0, 0], number: 0, picture: 0 },
    pass: { timeLimit: 60, minGap: 0 }, robot, place, rules,
  };
};

/** A length of tape from one point to another, 4 cm wide. */
const tape = (x1: number, y1: number, x2: number, y2: number): Box => {
  const long = Math.hypot(x2 - x1, y2 - y1);
  return { x: (x1 + x2) / 2 - long / 2, y: (y1 + y2) / 2 - 0.02, w: long, h: 0.04, angle: Math.atan2(y2 - y1, x2 - x1) };
};

/** A fully wired workshop robot with the line sensor. */
const lineRobot = (place: Place, rules: Rule[]): Scene => {
  const base = structuredClone(workshopStarters.empty);
  return {
    ...base,
    robot: { ...base.robot, line: 'twin', wires: [...wiringGuide, ...extraGuide.filter((w) => w.some((pin) => pin.startsWith('line.')))] } as Scene['robot'],
    place, rules, pass: { timeLimit: 60, minGap: 0 },
  };
};

export const missions: Record<Mission, Scene> = {
  // Cones stand between the robot and the flag.
  avoid: ready(
    room({ w: 5, h: 3, start: { x: 0.6, y: 1.5, dir: 0 }, goal: { x: 4.3, y: 1.5, r: 0.25 }, boxes: [box('cone', 2, 1.35, 0.25, 0.25)] }),
    [{ when: { type: 'near', dir: 'front', dist: 0.35 }, do: { type: 'stop' } }, arrived, { when: { type: 'otherwise' }, do: { type: 'goToGoal', speed: 0.5 } }],
  ),
  // The flag is off to one side, so driving straight misses it.
  target: ready(
    room({ w: 5, h: 4, start: { x: 0.6, y: 1, dir: 0 }, goal: { x: 4, y: 3, r: 0.25 } }),
    [{ when: { type: 'near', dir: 'front', dist: 0.3 }, do: { type: 'stop' } }, arrived, { when: { type: 'otherwise' }, do: { type: 'forward', speed: 0.5 } }],
  ),
  // The tape bends; driving straight leaves it.
  line: lineRobot(
    room({
      w: 3.4, h: 2.4, start: { x: 0.4, y: 0.6, dir: 0 }, goal: { x: 2.75, y: 1.35, r: 0.18 },
      tape: [tape(0.3, 0.6, 1.3, 0.6), tape(1.28, 0.59, 1.85, 0.9), tape(1.83, 0.89, 2.3, 1.35), tape(2.28, 1.35, 2.95, 1.35)],
    }),
    [arrived, { when: { type: 'otherwise' }, do: { type: 'forward', speed: 0.3 } }],
  ),
  // The flag is round a corner, out of sight.
  explore: ready(
    room({ w: 4, h: 3, start: { x: 0.6, y: 0.6, dir: 0 }, goal: { x: 1.2, y: 2.4, r: 0.3 }, boxes: [box('wall', 0, 1.4, 2.6, 0.15)] }),
    [arrived, { when: { type: 'near', dir: 'front', dist: 0.4 }, do: { type: 'stop' } }, { when: { type: 'otherwise' }, do: { type: 'forward', speed: 0.5 } }],
  ),
  // Keep a wall on the right and it leads to the flag.
  wall: ready(
    room({ w: 4, h: 3, start: { x: 0.5, y: 0.4, dir: 0 }, goal: { x: 2, y: 2.6, r: 0.3 }, boxes: [box('wall', 1.5, 1.2, 1.2, 0.6)] }),
    [arrived, { when: { type: 'near', dir: 'front', dist: 0.4 }, do: { type: 'stop' } }, { when: { type: 'otherwise' }, do: { type: 'forward', speed: 0.4 } }],
  ),
};
