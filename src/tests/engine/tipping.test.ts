// Checks Rapier's rocking and tipping against a separate calculation that shares no code with the engine.

import { assert, beforeAll, test } from 'vitest';

import { catalogue } from '../../parts/catalogue';
import { starters } from '../../parts/places';
import { initEngine, runScene } from '../../engine/index';
import type { Frame } from '../../engine/index';
import { describeRobot } from '../../engine/robot';

beforeAll(initEngine);

type Loose = any;

/**
 * A body pivoting on its front wheels while they brake at `a` from `speed`, then hold still.
 * Returns the largest lean in radians. Starting off is the same movement seen backwards: the body
 * pivots on its back wheels while they speed up at `a`, then keep a steady speed.
 */
function largestLean(height: number, ahead: number, k2: number, a: number, speed: number): number {
  const gravity = 9.81;
  const dt = 1e-5;
  const reach = Math.hypot(height, ahead);
  const tips = Math.atan2(ahead, height);
  let lean = 0, spin = 0, wheel = speed, largest = 0;
  for (let t = 0; t < 6; t += dt) {
    const x = -reach * Math.sin(tips - lean);
    const z = reach * Math.cos(tips - lean);
    const inertia = k2 + reach * reach;
    let turning = (gravity * x) / inertia;
    if (wheel > 0) {
      const free = -a + spin * spin * x;
      turning = (gravity * x - z * free) / (inertia - z * z);
      wheel += (free - turning * z) * dt;
    }
    spin += turning * dt;
    lean += spin * dt;
    if (lean <= 0) {
      lean = 0;
      spin = 0;
      if (wheel <= 0) break;
    }
    largest = Math.max(largest, lean);
    if (lean > tips) return Infinity;
  }
  return largest;
}

const leanOf = (f: Frame) => Math.asin(Math.min(1, 2 * f.qw * f.qy));

test('rocking and tipping agree with a separate calculation', () => {
  let tipped = 0;
  for (const base of [0.3, 0.5, 0.6, 0.8]) {
    for (const speed of [0.6, 0.8, 1, 1.2, 1.5]) {
      const scene: Loose = structuredClone(starters.hospital);
      scene.robot.load.base = base;
      scene.rules[2].do.speed = speed;
      scene.rules[0].when.dist = 3;
      Object.assign(scene.place, { w: 12, boxes: [], goal: { x: 11, y: 1.5, r: 0.2 } });
      const robot = describeRobot(scene.robot, catalogue, 9.81);
      const expected = largestLean(robot.balanceHeight, 0.15, robot.rockInertia / robot.mass, robot.maxBrake, speed);

      const output = runScene(scene, catalogue);
      if (!output.ok) assert.fail('the scene was refused');
      const name = `load ${base} m up at ${speed} m/s`;
      assert.strictEqual(output.result.outcome === 'tipped', expected === Infinity, name);
      if (expected === Infinity) tipped += 1;
      else assert.ok(Math.abs(Math.max(...output.frames.map(leanOf)) - expected) < 0.01, name);
    }
  }
  assert.ok(tipped > 3 && tipped < 17, 'the cases must cover both results');
});

test('leaning back when starting off agrees with the same calculation', () => {
  let tipped = 0;
  // At 0.9 m the push is within 1% of the limit, where a millimetre of give in the wheels decides. So start above it.
  for (const base of [1, 1.2, 1.35, 1.5]) {
    for (const speed of [0.3, 0.6, 1, 1.5]) {
      const scene: Loose = structuredClone(starters.hospital);
      scene.robot.load.base = base;
      scene.robot.load.mass = 15;
      scene.robot.load.forward = -0.05;
      scene.rules = [{ when: { type: 'otherwise' }, do: { type: 'forward', speed } }];
      Object.assign(scene.place, { w: 20, boxes: [], goal: { x: 19, y: 1.5, r: 0.2 } });
      scene.pass.timeLimit = 8;
      const robot = describeRobot(scene.robot, catalogue, 9.81);
      const expected = largestLean(robot.balanceHeight, robot.support.back, robot.rockInertia / robot.mass, robot.maxDrive, speed);

      const output = runScene(scene, catalogue);
      if (!output.ok) assert.fail('the scene was refused');
      const name = `load ${base} m up, starting at ${speed} m/s`;
      const didTip = output.result.cause!.params.during === 'startingUp';
      const lean = Math.max(...output.frames.map((f) => -leanOf(f)));
      assert.strictEqual(didTip, expected === Infinity, name);
      if (expected === Infinity) tipped += 1;
      else assert.ok(Math.abs(lean - expected) < 0.01, name);
    }
  }
  assert.ok(tipped > 2 && tipped < 14, 'the cases must cover both results');
});

test('a robot that tips is shown falling over', () => {
  const output = runScene(starters.hospital, catalogue);
  if (!output.ok) assert.fail('the scene was refused');
  assert.strictEqual(output.result.outcome, 'tipped');
  assert.ok(leanOf(output.frames.at(-1)!) > 0.9);
});
