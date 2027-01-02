import { beforeAll, describe, expect, it } from 'vitest';
import { assembleScene, assemblyOf, initEngine, makeProgram, runScene, validateScene } from '../../engine/index';
import type { Rule, Scene, Step } from '../../engine/types';
import { catalogue } from '../../parts/catalogue';
import { MISSIONS, missions } from '../../parts/missions';
import { blankPlace } from '../../parts/places';
import { wiringGuide, workshopStarters } from '../../parts/workshop';

beforeAll(() => initEngine());

/** A wired workshop robot in the middle of a large empty room. */
function room(rules: Rule[], chassis = 'mini', wheels = 'mini'): Scene {
  const base = structuredClone(workshopStarters.empty);
  (base.robot as { wires: unknown }).wires = structuredClone(wiringGuide);
  const built = assembleScene(base, { ...assemblyOf(base.robot as never), chassis, wheels }, catalogue)!;
  return {
    ...built,
    place: { ...structuredClone(blankPlace), w: 8, h: 8, start: { x: 4, y: 4, dir: 0 }, goal: { x: 7.5, y: 7.5, r: 0.2 } },
    rules,
    pass: { timeLimit: 30, minGap: 0 },
  };
}

/** Runs the steps once (on a timer that is already due), then stands still. */
const once = (steps: Step[], chassis?: string, wheels?: string) => {
  const scene = room([
    { when: { type: 'after', seconds: 20 }, do: { type: 'stop' } },
    { when: { type: 'otherwise' }, do: { type: 'steps', steps } },
  ], chassis, wheels);
  // One pass only: a long wait at the end keeps the sequence from starting again.
  const first = scene.rules[1].do as { steps: Step[] };
  first.steps = [...steps, { type: 'wait', seconds: 30 }];
  scene.pass.timeLimit = 15;
  const out = runScene(scene, catalogue);
  if (!out.ok) throw new Error(out.issues.map((i) => `${i.code} ${i.path}`).join());
  return out;
};
const turnedBy = (frames: { dir: number }[]) => frames.slice(1).reduce((sum, f, i) => {
  const d = f.dir - frames[i].dir;
  return sum + Math.atan2(Math.sin(d), Math.cos(d));
}, 0) * (180 / Math.PI);

const arrived: Rule = { when: { type: 'atGoal' }, do: { type: 'stop' } };
const closer = (dist: number) => ({ type: 'near' as const, dir: 'front' as const, dist });
const otherwise = (action: Rule['do']): Rule => ({ when: { type: 'otherwise' }, do: action });
const drive = (type: 'forward' | 'goToGoal', speed: number) => ({ type, speed });
const turnLeft: Step = { type: 'turn', deg: 90 };
const turnRight: Step = { type: 'turn', deg: -90 };
const ahead: Step = { type: 'move', metres: 0.5, speed: 0.4 };

/** One answer for each mission, to show that it can be solved. */
const ANSWERS: Record<(typeof MISSIONS)[number], Rule[]> = {
  avoid: [{ when: closer(0.35), do: { type: 'steps', steps: [{ type: 'stop' }, turnRight, ahead, turnLeft, ahead] } }, arrived, otherwise(drive('goToGoal', 0.5))],
  target: [{ when: closer(0.3), do: { type: 'stop' } }, arrived, otherwise(drive('goToGoal', 0.5))],
  line: [arrived, { when: { type: 'onLine' }, do: { type: 'followLine', speed: 0.25 } }, otherwise(drive('forward', 0.15))],
  explore: [arrived, { when: closer(0.4), do: { type: 'steps', steps: [{ type: 'stop' }, turnLeft] } }, otherwise(drive('forward', 0.5))],
  wall: [arrived, { when: closer(0.4), do: { type: 'steps', steps: [{ type: 'stop' }, turnLeft] } }, otherwise(drive('forward', 0.4))],
};

describe('missions', () => {
  for (const key of MISSIONS) {
    it(`${key}: the starting rules fail and an answer passes`, () => {
      const passed = (rules: Rule[]) => {
        const out = runScene({ ...structuredClone(missions[key]), rules }, catalogue);
        if (!out.ok) throw new Error(out.issues.map((i) => `${i.code} ${i.path}`).join());
        return out.result.passed;
      };
      expect(passed(missions[key].rules)).toBe(false);
      expect(passed(ANSWERS[key])).toBe(true);
    });
  }
});

describe('sequences of steps', () => {
  for (const chassis of ['mini', 'fourWheel', 'tracked']) {
    for (const wheels of ['mini', 'large']) {
      it(`turns by the angle asked: ${chassis}, ${wheels} wheels`, () => {
        for (const deg of [90, -90, 180]) {
          const got = turnedBy(once([{ type: 'turn', deg }], chassis, wheels).frames);
          expect(Math.abs(got - deg)).toBeLessThan(8);
        }
      });
      it(`moves the distance asked: ${chassis}, ${wheels} wheels`, () => {
        const end = once([{ type: 'move', metres: 0.5, speed: 0.5 }], chassis, wheels).frames.at(-1)!;
        expect(Math.abs(end.x - 4 - 0.5)).toBeLessThan(0.06);
      });
    }
  }

  it('does not end the run while it waits', () => {
    const { frames } = once([{ type: 'wait', seconds: 3 }, { type: 'move', metres: 0.4, speed: 0.4 }]);
    expect(frames.at(-1)!.x).toBeGreaterThan(4.3);
  });

  it('shows which step is running', () => {
    const { frames } = once([{ type: 'turn', deg: 90 }, { type: 'move', metres: 0.3, speed: 0.4 }]);
    expect([...new Set(frames.flatMap((f) => (f.step === undefined ? [] : [f.step])))]).toEqual([0, 1, 2]);
  });

  it('joins checks with "and" and "or", and counts time', () => {
    const speedAt = (when: Rule['when']) => {
      const out = runScene(room([{ when, do: { type: 'forward', speed: 0.4 } }, { when: { type: 'otherwise' }, do: { type: 'stop' } }]), catalogue);
      return out.ok && out.frames.at(-1)!.x > 4.1;
    };
    const near = { type: 'near' as const, dir: 'front' as const, dist: 0.3 };
    const far = { type: 'far' as const, dir: 'front' as const, dist: 0.3 };
    expect(speedAt({ type: 'any', of: [near, far] })).toBe(true);
    expect(speedAt({ type: 'all', of: [near, far] })).toBe(false);
    expect(speedAt({ type: 'after', seconds: 2 })).toBe(true);
  });

  it('writes each step into the program', () => {
    const text = makeProgram([
      { when: { type: 'all', of: [{ type: 'near', dir: 'front', dist: 0.3 }, { type: 'after', seconds: 1 }] }, do: { type: 'steps', steps: [{ type: 'turn', deg: -90 }, { type: 'wait', seconds: 1 }] } },
      { when: { type: 'otherwise' }, do: { type: 'forward', speed: 0.5 } },
    ]).map((l) => l.text).join('\n');
    expect(text).toContain('if distance("front") < 0.3 and time() >= 1:\n        turn_right(90)\n        wait(1)\n    else:');
  });

  it('refuses damaged steps', () => {
    for (const steps of [[], [{ type: 'turn', deg: 0 }], [{ type: 'move', metres: 99, speed: 0.4 }], [{ type: 'jump' }], [{ type: 'wait', seconds: 1, extra: 1 }], null]) {
      const scene = room([{ when: { type: 'otherwise' }, do: { type: 'steps', steps: steps as Step[] } }]);
      expect(validateScene(scene, catalogue).ok).toBe(false);
    }
  });
});
