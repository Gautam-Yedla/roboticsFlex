// The explanation must be right, not only the physics.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { catalogue } from '../../parts/catalogue.js';
import { starters } from '../../parts/places.js';
import { checkScene, runScene } from '../../engine/index.js';

const run = (name, edit) => {
  const scene = structuredClone(starters[name]);
  edit(scene);
  const output = runScene(scene, catalogue);
  assert.ok(output.ok, JSON.stringify(output.issues));
  return output;
};

test('sliding out of the goal and into something is still a slide', () => {
  const { result, ghost } = run('kitchen', (s) => {
    s.rules.shift(); // no "too close" card
    s.place.goal.r = 0.1;
    s.place.boxes[0].x = 4.15;
  });
  assert.equal(result.outcome, 'hit');
  assert.equal(result.cause.code, 'SLID_TOO_FAR');
  assert.equal(ghost.belief, 'brakes-always-work');
});

test('the stopping distance is right when braking starts on one surface and ends on another', () => {
  const { result, frames } = run('kitchen', (s) => {
    s.rules[0].when.dist = 0.4;
    s.rules[2].do.speed = 1.5;
    s.place.surfaces[0] = { x: 3.5, y: 1, w: 0.5, h: 2, kind: 'soapy' };
  });
  assert.equal(result.cause.code, 'SLID_TOO_FAR');
  const start = frames.find((f) => f.rule === 0);
  assert.ok(start.x < 3.5, 'braking must begin on the dry part');
  const { speedMs, neededM } = result.cause.params;
  const expected = result.stop.x - start.x + speedMs ** 2 / (2 * 0.1 * 9.81);
  assert.ok(Math.abs(neededM - expected) < 0.005, `${neededM} should be ${expected}`);
});

test('the "brakes always work" ghost never tips over', () => {
  const { result, ghost } = run('hospital', (s) => {
    s.place.surface = 'ice';
    s.place.goal.x = 4.6;
    s.rules[2].do.speed = 1.5;
  });
  assert.equal(result.cause.code, 'SLID_TOO_FAR');
  assert.equal(ghost.belief, 'brakes-always-work');
  assert.notEqual(ghost.result.outcome, 'tipped');
});

test('a robot that falls over standing still has no ghost about load height', () => {
  const { result, ghost } = run('kitchen', (s) => {
    s.robot.load.forward = 0.5;
    s.robot.load.mass = 30;
  });
  assert.equal(result.cause.params.during, 'standing');
  assert.ok(ghost === null);
});

test('"go to the goal" counts as a card that can stop', () => {
  const scene = structuredClone(starters.kitchen);
  scene.rules = scene.rules.slice(-1);
  assert.deepEqual(checkScene(scene, catalogue).warnings, []);
});
