// The explanation must be right, not only the physics.

import { assert, beforeAll, test } from 'vitest';

import { catalogue } from '../../parts/catalogue';
import { starters } from '../../parts/places';
import { checkScene, initEngine, runScene } from '../../engine/index';

beforeAll(initEngine);

// Tests edit scenes freely, so without type checks.
type Loose = any;

const run = (name: keyof typeof starters, edit: (scene: Loose) => void) => {
  const scene = structuredClone(starters[name]);
  edit(scene);
  const output = runScene(scene, catalogue);
  if (!output.ok) assert.fail(JSON.stringify(output.issues));
  return output;
};

test('sliding out of the goal and into something is still a slide', () => {
  const { result, ghost } = run('kitchen', (s) => {
    s.rules.shift(); // no "too close" card
    s.place.goal.r = 0.1;
    s.place.boxes[0].x = 4.15;
  });
  assert.strictEqual(result.outcome, 'hit');
  assert.strictEqual(result.cause!.code, 'SLID_TOO_FAR');
  assert.strictEqual(ghost!.belief, 'brakes-always-work');
});

test('the stopping distance is right when braking starts on one surface and ends on another', () => {
  const { result, frames } = run('kitchen', (s) => {
    s.rules[0].when.dist = 0.4;
    s.rules[2].do.speed = 1.5;
    s.place.surfaces[0] = { x: 3.5, y: 1, w: 0.5, h: 2, kind: 'soapy' };
  });
  assert.strictEqual(result.cause!.code, 'SLID_TOO_FAR');
  const start = frames.find((f) => f.rule === 0)!;
  assert.ok(start.x < 3.5, 'braking must begin on the dry part');
  const { speedMs, neededM } = result.cause!.params as Record<string, number>;
  const expected = result.stop.x - start.x + speedMs ** 2 / (2 * 0.1 * 9.81);
  assert.ok(Math.abs(neededM - expected) < 0.005, `${neededM} should be ${expected}`);
});

test('the "brakes always work" ghost never tips over', () => {
  const { result, ghost } = run('hospital', (s) => {
    s.place.surface = 'ice';
    s.place.goal.x = 4.6;
    s.rules[2].do.speed = 1.5;
  });
  assert.strictEqual(result.cause!.code, 'SLID_TOO_FAR');
  assert.strictEqual(ghost!.belief, 'brakes-always-work');
  assert.notStrictEqual(ghost!.result.outcome, 'tipped');
});

test('a robot that falls over standing still has no ghost about load height', () => {
  const { result, ghost } = run('kitchen', (s) => {
    s.robot.load.forward = 0.5;
    s.robot.load.mass = 30;
  });
  assert.strictEqual(result.cause!.params.during, 'standing');
  assert.isNull(ghost);
});

test('"go to the goal" counts as a card that can stop', () => {
  const scene = structuredClone(starters.kitchen);
  scene.rules = scene.rules.slice(-1);
  assert.deepEqual(checkScene(scene, catalogue).warnings, []);
});

test('a tall load that leans into something is a balance problem, not a steering one', () => {
  const { result, ghost } = run('hospital', (s) => {
    s.robot.load.base = 0.55;
    s.rules[2].do.speed = 1.5;
  });
  assert.strictEqual(result.outcome, 'hit');
  assert.strictEqual(result.cause!.code, 'LEANED_INTO_IT');
  assert.strictEqual(result.cause!.fix, 'robot');
  assert.strictEqual(ghost!.belief, 'load-height-does-not-matter');
});
