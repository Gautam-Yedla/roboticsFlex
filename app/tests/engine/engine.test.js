import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

import { catalogue } from '../../parts/catalogue.js';
import { starters } from '../../parts/places.js';
import { LIMITS, checkScene, openSceneText, runScene, sceneFingerprint, validateScene } from '../../engine/index.js';
import { describeRobot } from '../../engine/robot.js';
import { atan2, cos, sin } from '../../engine/math.js';
import { Sha256 } from '../../engine/sha256.js';
import { runDeviceScenes } from './device-scenes.js';
import { EXPECTED } from './device-expected.js';

const near = (actual, expected, tolerance) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`);

const change = (name, edit) => {
  const scene = structuredClone(starters[name]);
  edit(scene);
  return scene;
};
const run = (scene) => {
  const output = runScene(scene, catalogue);
  assert.ok(output.ok, JSON.stringify(output.issues));
  return output;
};
const codes = (list) => list.map((item) => item.code);

/** An empty 20 m hall where the robot stops for the far wall. */
const hall = (speed, grip, gravity = 9.81) =>
  change('kitchen', (s) => {
    s.place = {
      ...s.place, gravity, w: 20, h: 4, boxes: [], start: { x: 1, y: 2, dir: 0 }, goal: { x: 15, y: 2, r: 5 },
      surfaces: [{ x: 0, y: 0, w: 20, h: 4, kind: 'measured', grip }],
    };
    s.rules = [
      { when: { type: 'near', dir: 'front', dist: 4 }, do: { type: 'stop' } },
      { when: { type: 'otherwise' }, do: { type: 'forward', speed } },
    ];
  });

// --- Building blocks ---

test('portable maths agrees with the built-in functions', () => {
  for (let a = -20; a <= 20; a += 0.0137) {
    near(sin(a), Math.sin(a), 1e-13);
    near(cos(a), Math.cos(a), 1e-13);
  }
  for (let x = -3; x <= 3; x += 0.25) for (let y = -3; y <= 3; y += 0.25) near(atan2(y, x), Math.atan2(y, x), 1e-13);
});

test('SHA-256 agrees with Node', () => {
  for (const size of [0, 1, 55, 56, 63, 64, 65, 1000]) {
    const text = 'a'.repeat(size);
    assert.equal(new Sha256().text(text).hex(), createHash('sha256').update(text).digest('hex'));
  }
});

// --- Physics against hand calculations ---

test('braking distance is speed² ÷ (2 × grip × gravity) when grip is the limit', () => {
  for (const [speed, grip, gravity] of [[1, 0.1, 9.81], [0.6, 0.1, 9.81], [1.2, 0.2, 9.81], [1, 0.3, 3.71]]) {
    const { frames } = run(hall(speed, grip, gravity));
    const start = frames.find((f) => f.rule === 0);
    near(start.speed, speed, 1e-9);
    near(frames.at(-1).x - start.x, (speed * speed) / (2 * grip * gravity), 0.005);
  }
});

test('braking is limited by the motor when grip is plentiful', () => {
  const scene = hall(1.2, 1.5);
  const { maxBrake } = describeRobot(scene.robot, catalogue, 9.81);
  near(maxBrake, 3 / 0.05 / 9.5, 1e-12); // 3 Nm, 5 cm wheels, 9.5 kg
  const { frames } = run(scene);
  const start = frames.find((f) => f.rule === 0);
  near(frames.at(-1).x - start.x, 1.44 / (2 * maxBrake), 0.005);
});

test('the robot never goes faster than its motors allow', () => {
  const { frames } = run(hall(3, 1.5));
  near(Math.max(...frames.map((f) => f.speed)), 1.5, 1e-9); // 30 rad/s × 5 cm
});

test('balance point and tipping limit match a hand calculation', () => {
  const info = describeRobot(starters.hospital.robot, catalogue, 9.81);
  const balance = (7.5 * 0.08 + 10 * (0.15 + 0.55 + 0.2)) / 17.5;
  near(info.balanceHeight, balance, 1e-12);
  near(info.tipLimits.braking, (9.81 * 0.15) / balance, 1e-12);
});

// --- Three places, three causes, one engine ---

test('kitchen: slides into the table; slower passes', () => {
  const { result, ghost } = run(starters.kitchen);
  assert.equal(result.cause.code, 'SLID_TOO_FAR');
  near(result.cause.params.neededM, 0.51, 0.005);
  assert.equal(ghost.belief, 'brakes-always-work');
  assert.equal(ghost.result.outcome, 'passed');
  assert.ok(run(change('kitchen', (s) => { s.rules[2].do.speed = 0.6; })).result.passed);
});

test('hospital: tips when braking; a lower load passes', () => {
  const { result, ghost, warnings } = run(starters.hospital);
  assert.equal(result.cause.code, 'TIPPED_OVER');
  assert.equal(result.cause.params.during, 'braking');
  assert.equal(ghost.belief, 'load-height-does-not-matter');
  assert.deepEqual(codes(warnings), ['TIPS_WHEN_BRAKING']);
  assert.ok(run(change('hospital', (s) => { s.robot.load.base = 0.1; })).result.passed);
});

test('library: the basket does not fit; a narrower one passes', () => {
  const { result, ghost } = run(starters.library);
  assert.equal(result.cause.code, 'DOES_NOT_FIT');
  near(result.cause.params.openingM, 0.6, 1e-9);
  assert.equal(result.cause.params.part, 'load');
  assert.equal(ghost, null);
  assert.ok(run(change('library', (s) => { s.robot.load.width = 0.5; })).result.passed);
});

test('the engine contains no place names', () => {
  const folder = new URL('../../engine/', import.meta.url);
  const names = new RegExp(Object.keys(starters).concat('school', 'warehouse', 'farm', 'street', 'mars').join('|'), 'i');
  for (const file of readdirSync(folder)) assert.doesNotMatch(readFileSync(new URL(file, folder), 'utf8'), names, file);
});

// --- Other outcomes ---

test('other failures are named', () => {
  const cause = (scene) => run(scene).result.cause.code;
  const noStop = [{ when: { type: 'otherwise' }, do: { type: 'forward', speed: 1 } }];
  assert.equal(cause(change('kitchen', (s) => { s.rules = noStop; })), 'DID_NOT_STOP');
  // A heavy load needs about 31 cm to stop, but the card only allows 15 cm.
  assert.equal(cause(change('kitchen', (s) => { s.place.surfaces = []; s.robot.load.mass = 30; s.rules[0].when.dist = 0.15; s.rules[2].do = { type: 'forward', speed: 1 }; s.rules.splice(1, 1); })), 'BRAKED_TOO_LATE');
  assert.equal(cause(change('kitchen', (s) => { s.rules = [{ when: { type: 'otherwise' }, do: { type: 'stop' } }]; })), 'STOPPED_OUTSIDE_GOAL');
  assert.equal(cause(change('kitchen', (s) => { s.pass.timeLimit = 1; })), 'OUT_OF_TIME');
  assert.equal(cause(change('kitchen', (s) => { s.rules[2].do.speed = 0.6; s.pass.minGap = 0.3; })), 'TOO_CLOSE');
  assert.equal(cause(change('kitchen', (s) => { s.robot.load.forward = 0.5; s.robot.load.mass = 30; })), 'TIPPED_OVER');
});

// --- Rules ---

test('the first matching card wins', () => {
  const scene = change('kitchen', (s) => {
    s.rules = [
      { when: { type: 'near', dir: 'front', dist: 4 }, do: { type: 'stop' } },
      { when: { type: 'near', dir: 'front', dist: 4 }, do: { type: 'forward', speed: 1 } },
      { when: { type: 'otherwise' }, do: { type: 'forward', speed: 1 } },
    ];
  });
  assert.ok(run(scene).frames.every((f) => f.rule === 0));
});

test('"go to the goal" turns to face the goal first', () => {
  const { result } = run(change('hospital', (s) => { s.robot.load = null; s.place.start.dir = 2; }));
  assert.ok(result.passed);
});

test('rule warnings', () => {
  const warn = (rules) => codes(checkScene(change('kitchen', (s) => { s.rules = rules; }), catalogue).warnings);
  const stop = { type: 'stop' };
  const other = (action) => ({ when: { type: 'otherwise' }, do: action });
  const close = (dist) => ({ when: { type: 'near', dir: 'front', dist }, do: stop });
  const go = { type: 'forward', speed: 1 };
  assert.deepEqual(warn([close(0.5), close(0.3), other(go)]), ['NEVER_REACHED']);
  assert.deepEqual(warn([close(0.3), close(0.5), other(go)]), []);
  assert.deepEqual(warn([other(stop)]), ['NEVER_MOVES']);
  assert.deepEqual(warn([other(go)]), ['NEVER_STOPS']);
  assert.deepEqual(warn([close(0.3), other({ type: 'forward', speed: 3 })]), ['FASTER_THAN_ROBOT']);
});

// --- Untrusted scenes ---

test('starters are valid and survive a trip through text', () => {
  for (const scene of Object.values(starters)) {
    const opened = openSceneText(JSON.stringify(scene), catalogue);
    assert.deepEqual(opened.issues, []);
    assert.equal(sceneFingerprint(opened.scene), sceneFingerprint(scene));
  }
});

test('broken, huge, newer and hostile scenes are refused', () => {
  const open = (text) => codes(openSceneText(text, catalogue).issues);
  assert.deepEqual(open('{nope'), ['NOT_READABLE']);
  assert.deepEqual(open('null'), ['WRONG_TYPE']);
  assert.deepEqual(open(' '.repeat(30000)), ['TOO_BIG']);
  assert.deepEqual(open('{"format":"other"}'), ['NOT_A_SCENE']);
  assert.deepEqual(open(JSON.stringify({ ...starters.kitchen, v: 3 })), ['NEEDS_NEWER_APP']);

  const text = JSON.stringify(starters.kitchen);
  assert.deepEqual(open(text.replace('"seed":1', '"seed":1,"__proto__":{"x":1}')), ['UNKNOWN_FIELD']);
  assert.deepEqual(open(text.replace('"gravity":9.81', '"gravity":1e999')), ['WRONG_TYPE']);

  const refused = (edit) => codes(validateScene(change('kitchen', edit), catalogue).issues);
  assert.deepEqual(refused((s) => { s.robot.chassis = 'constructor'; }), ['UNKNOWN_PART']);
  assert.deepEqual(refused((s) => { s.rules[0].when.type = 'toString'; }), ['UNKNOWN_CARD']);
  assert.deepEqual(refused((s) => { s.place.pack = '<img src=x>'; }), ['UNKNOWN_VALUE']);
  assert.deepEqual(refused((s) => { s.rules.pop(); }), ['OTHERWISE_MUST_BE_LAST']);
  assert.deepEqual(refused((s) => { s.place.people = [{}]; }), ['NOT_SUPPORTED_YET']);
  assert.deepEqual(refused((s) => { s.pass.timeLimit = 1e9; }), ['OUT_OF_RANGE']);
});

test('field names from strangers cannot carry page code', () => {
  const scene = { ...structuredClone(starters.kitchen), '<img src=x onerror=alert(1)>': 1 };
  for (const { path } of validateScene(scene, catalogue).issues) assert.doesNotMatch(path, /[<>"'&=]/);
});

test('every limit matches what the scene checks accept', () => {
  const scene = (key, value) => change('kitchen', (s) => { s.robot.load[key] = value; });
  for (const [key, { min, max }] of Object.entries(LIMITS.load)) {
    assert.ok(validateScene(scene(key, min), catalogue).ok && validateScene(scene(key, max), catalogue).ok, key);
    assert.ok(!validateScene(scene(key, max + 0.1), catalogue).ok, key);
  }
});

test('no single damaged field can crash the engine', () => {
  const bad = [null, -1, 1e308, NaN, 'x', [], {}, true, undefined];
  const visit = (node, path, edits) => {
    for (const key of Object.keys(node)) {
      edits.push([...path, key]);
      if (node[key] && typeof node[key] === 'object') visit(node[key], [...path, key], edits);
    }
    return edits;
  };
  for (const path of visit(starters.kitchen, [], [])) {
    for (const value of bad) {
      const scene = structuredClone(starters.kitchen);
      const parent = path.slice(0, -1).reduce((o, k) => o[k], scene);
      parent[path.at(-1)] = value;
      assert.doesNotThrow(() => runScene(scene, catalogue), `${path.join('.')} = ${String(value)}`);
    }
  }
});

test('a blocked start and a challenge without rules cannot run', () => {
  assert.deepEqual(codes(runScene(change('kitchen', (s) => { s.place.start.x = 4.2; }), catalogue).issues), ['START_IS_BLOCKED']);
  const challenge = change('kitchen', (s) => { s.mode = 'challenge'; s.rules = []; });
  assert.ok(validateScene(challenge, catalogue).ok);
  assert.deepEqual(codes(runScene(challenge, catalogue).issues), ['NO_RULES']);
});

// --- Same result everywhere ---

test('the same scene always gives the same run fingerprint', () => {
  assert.equal(run(starters.kitchen).fingerprints.run, run(starters.kitchen).fingerprints.run);
});

test('the 50 device scenes give the expected fingerprint and varied outcomes', () => {
  const { runs, combined } = runDeviceScenes();
  assert.equal(combined, EXPECTED);
  assert.ok(new Set(runs.map((r) => r.outcome)).size >= 4);
});

test('the engine does not use maths functions that vary between browsers', () => {
  const folder = new URL('../../engine/', import.meta.url);
  const allowed = new Set(['sqrt', 'floor', 'abs', 'min', 'max']);
  for (const file of readdirSync(folder)) {
    const code = readFileSync(new URL(file, folder), 'utf8').replace(/\/\/.*$/gm, '');
    for (const [, name] of code.matchAll(/Math\.(\w+)/g)) assert.ok(allowed.has(name), `${file} uses Math.${name}`);
    assert.doesNotMatch(code, /\w \*\* \w/, file);
  }
});
