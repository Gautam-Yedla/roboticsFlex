// Opens and checks scene files. Scenes can come from strangers, so nothing is trusted.

import { Sha256 } from './sha256.js';
import { listPins } from './circuit.js';

export const ENGINE_VERSION = '0.1.0';
/** Version 1: a ready-made robot. Version 2: a robot with a board, a driver and wires. */
export const SCENE_VERSION = 2;

/** Every range is { min, max }, ready for sliders. Plain numbers are the most allowed. */
export const LIMITS = {
  textBytes: 20 * 1024,
  boxes: 60,
  surfaces: 20,
  rules: 12,
  wires: 40,
  placeSize: { min: 1, max: 20 },
  timeLimit: { min: 1, max: 120 },
  minGap: { min: 0, max: 2 },
  gravity: { min: 0.1, max: 30 },
  grip: { min: 0.01, max: 1.5 },
  speed: { min: 0.05, max: 3 },
  sensorDist: { min: 0.05, max: 4 },
  load: {
    mass: { min: 0, max: 30 },
    length: { min: 0.01, max: 1 },
    width: { min: 0.01, max: 1 },
    height: { min: 0.01, max: 1.5 },
    base: { min: 0, max: 1.5 },
    forward: { min: -0.5, max: 0.5 },
  },
};

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/** Field names come from strangers, so only harmless characters are passed on to the screens. */
const safeName = (key) => key.slice(0, 40).replace(/[^\w-]/g, '?');

class Checker {
  constructor() {
    this.issues = [];
  }

  add(code, path, params = {}) {
    this.issues.push({ code, path, params });
    return false;
  }

  /** Checks that an object has every required key and no unknown ones. */
  object(value, path, required, optional = []) {
    if (!isObject(value)) return this.add('WRONG_TYPE', path, { expected: 'object' });
    let ok = true;
    for (const key of required) {
      if (!has(value, key)) ok = this.add('MISSING', `${path}.${key}`);
    }
    for (const key of Object.keys(value)) {
      if (!required.includes(key) && !optional.includes(key)) ok = this.add('UNKNOWN_FIELD', `${path}.${safeName(key)}`);
    }
    return ok;
  }

  number(value, path, min, max) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return this.add('WRONG_TYPE', path, { expected: 'number' });
    if (value < min || value > max) return this.add('OUT_OF_RANGE', path, { min, max });
    return true;
  }

  within(value, path, range) {
    return this.number(value, path, range.min, range.max);
  }

  integer(value, path, min, max) {
    if (!this.number(value, path, min, max)) return false;
    return Number.isInteger(value) || this.add('WRONG_TYPE', path, { expected: 'whole number' });
  }

  list(value, path, max) {
    if (!Array.isArray(value)) return this.add('WRONG_TYPE', path, { expected: 'list' });
    return value.length <= max || this.add('TOO_MANY', path, { max });
  }

  oneOf(value, path, options) {
    return (typeof value === 'string' && options.includes(value)) || this.add('UNKNOWN_VALUE', path);
  }

  part(value, path, group) {
    return (typeof value === 'string' && has(group, value)) || this.add('UNKNOWN_PART', path);
  }
}

/** Only call this when every part is known, because the parts decide which pins exist. */
function checkWires(c, robot, workshop) {
  if (!c.list(robot.wires, 'robot.wires', LIMITS.wires)) return;
  const pins = listPins(robot, workshop);
  const seen = new Set();
  robot.wires.forEach((wire, i) => {
    const path = `robot.wires[${i}]`;
    if (!Array.isArray(wire) || wire.length !== 2) {
      c.add('WRONG_TYPE', path, { expected: 'two pins' });
      return;
    }
    if (!wire.every((pin) => typeof pin === 'string' && has(pins, pin))) {
      c.add('UNKNOWN_PIN', path);
      return;
    }
    const key = [...wire].sort().join(' ');
    if (wire[0] === wire[1]) c.add('WIRE_TO_ITSELF', path);
    else if (seen.has(key)) c.add('WIRE_TWICE', path);
    seen.add(key);
  });
}

function checkRobot(c, robot, catalogue, wired) {
  const path = 'robot';
  const parts = wired ? catalogue.workshop : catalogue;
  const kinds = ['chassis', 'wheels', 'motor', 'battery', ...(wired ? ['board', 'driver'] : [])];
  if (!c.object(robot, path, ['body', ...kinds, 'sensors', 'load', ...(wired ? ['wires'] : [])])) return;
  const before = c.issues.length;
  c.oneOf(robot.body, `${path}.body`, ['wheels']);
  for (const kind of kinds) c.part(robot[kind], `${path}.${kind}`, parts[kind]);
  if (c.list(robot.sensors, `${path}.sensors`, 1)) {
    robot.sensors.forEach((s, i) => c.part(s, `${path}.sensors[${i}]`, parts.sensors));
  }
  if (wired && c.issues.length === before) checkWires(c, robot, parts);
  const { load } = robot;
  if (load === null) return;
  if (!c.object(load, `${path}.load`, ['mass', 'length', 'width', 'height', 'base', 'forward'])) return;
  for (const [key, range] of Object.entries(LIMITS.load)) c.within(load[key], `${path}.load.${key}`, range);
}

function checkArea(c, area, path, place) {
  const inside = c.number(area.x, `${path}.x`, 0, place.w) & c.number(area.y, `${path}.y`, 0, place.h);
  if (!inside) return;
  c.number(area.w, `${path}.w`, 0.01, place.w);
  c.number(area.h, `${path}.h`, 0.01, place.h);
}

function checkPlace(c, place, catalogue) {
  const path = 'place';
  if (!c.object(place, path, ['pack', 'gravity', 'surface', 'w', 'h', 'boxes', 'surfaces', 'people', 'start', 'goal'])) return;
  if (typeof place.pack !== 'string' || !/^[a-z0-9-]{1,24}$/.test(place.pack)) c.add('UNKNOWN_VALUE', `${path}.pack`);
  c.within(place.gravity, `${path}.gravity`, LIMITS.gravity);
  c.part(place.surface, `${path}.surface`, catalogue.surfaces);
  const sized = c.within(place.w, `${path}.w`, LIMITS.placeSize) & c.within(place.h, `${path}.h`, LIMITS.placeSize);
  if (!sized) return;

  if (c.list(place.boxes, `${path}.boxes`, LIMITS.boxes)) {
    place.boxes.forEach((box, i) => {
      const p = `${path}.boxes[${i}]`;
      if (!c.object(box, p, ['x', 'y', 'w', 'h', 'kind'])) return;
      checkArea(c, box, p, place);
      if (typeof box.kind !== 'string' || !/^[a-z0-9-]{1,24}$/.test(box.kind)) c.add('UNKNOWN_VALUE', `${p}.kind`);
    });
  }
  if (c.list(place.surfaces, `${path}.surfaces`, LIMITS.surfaces)) {
    place.surfaces.forEach((patch, i) => {
      const p = `${path}.surfaces[${i}]`;
      if (!c.object(patch, p, ['x', 'y', 'w', 'h', 'kind'], ['grip'])) return;
      checkArea(c, patch, p, place);
      if (patch.kind === 'measured') c.within(patch.grip, `${p}.grip`, LIMITS.grip);
      else {
        c.part(patch.kind, `${p}.kind`, catalogue.surfaces);
        if (has(patch, 'grip')) c.add('UNKNOWN_FIELD', `${p}.grip`);
      }
    });
  }
  if (c.list(place.people, `${path}.people`, 5) && place.people.length > 0) c.add('NOT_SUPPORTED_YET', `${path}.people`);
  if (c.object(place.start, `${path}.start`, ['x', 'y', 'dir'])) {
    c.number(place.start.x, `${path}.start.x`, 0, place.w);
    c.number(place.start.y, `${path}.start.y`, 0, place.h);
    c.number(place.start.dir, `${path}.start.dir`, -6.3, 6.3);
  }
  if (c.object(place.goal, `${path}.goal`, ['x', 'y', 'r'])) {
    c.number(place.goal.x, `${path}.goal.x`, 0, place.w);
    c.number(place.goal.y, `${path}.goal.y`, 0, place.h);
    c.number(place.goal.r, `${path}.goal.r`, 0.05, 5);
  }
}

const WHEN = { near: ['dir', 'dist'], atGoal: [], otherwise: [] };
const DO = { stop: [], goToGoal: ['speed'], forward: ['speed'] };

function checkRules(c, rules, mode) {
  if (!c.list(rules, 'rules', LIMITS.rules)) return;
  if (mode === 'challenge') {
    if (rules.length > 0) c.add('CHALLENGE_HAS_RULES', 'rules');
    return;
  }
  if (rules.length === 0) {
    c.add('NO_RULES', 'rules');
    return;
  }
  rules.forEach((rule, i) => {
    const p = `rules[${i}]`;
    if (!c.object(rule, p, ['when', 'do'])) return;
    const { when } = rule;
    const action = rule.do;
    if (!isObject(when) || typeof when.type !== 'string' || !has(WHEN, when.type)) c.add('UNKNOWN_CARD', `${p}.when`);
    else if (c.object(when, `${p}.when`, ['type', ...WHEN[when.type]]) && when.type === 'near') {
      c.oneOf(when.dir, `${p}.when.dir`, ['front', 'left', 'right']);
      c.within(when.dist, `${p}.when.dist`, LIMITS.sensorDist);
    }
    if (!isObject(action) || typeof action.type !== 'string' || !has(DO, action.type)) c.add('UNKNOWN_CARD', `${p}.do`);
    else if (c.object(action, `${p}.do`, ['type', ...DO[action.type]]) && has(action, 'speed')) {
      c.within(action.speed, `${p}.do.speed`, LIMITS.speed);
    }
    const isLast = i === rules.length - 1;
    if (isObject(when) && (when.type === 'otherwise') !== isLast) c.add('OTHERWISE_MUST_BE_LAST', p);
  });
}

/** Checks a scene that is already an object. Returns { ok, issues }. */
export function validateScene(scene, catalogue) {
  const c = new Checker();
  if (!isObject(scene)) c.add('WRONG_TYPE', 'scene', { expected: 'object' });
  else if (scene.format !== 'rf-scene') c.add('NOT_A_SCENE', 'format');
  else if (Number.isInteger(scene.v) && scene.v > SCENE_VERSION) c.add('NEEDS_NEWER_APP', 'v');
  else if (scene.v !== 1 && scene.v !== 2) c.add('UNKNOWN_VERSION', 'v');
  else if (c.object(scene, 'scene', ['format', 'v', 'engine', 'seed', 'mode', 'label', 'robot', 'place', 'rules', 'pass'])) {
    if (typeof scene.engine !== 'string' || !/^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(scene.engine)) c.add('UNKNOWN_VALUE', 'engine');
    c.integer(scene.seed, 'seed', 0, 4294967295);
    c.oneOf(scene.mode, 'mode', ['run', 'challenge']);
    if (c.object(scene.label, 'label', ['words', 'number', 'picture'])) {
      if (c.list(scene.label.words, 'label.words', 2)) scene.label.words.forEach((w, i) => c.integer(w, `label.words[${i}]`, 0, 999));
      c.integer(scene.label.number, 'label.number', 0, 999);
      c.integer(scene.label.picture, 'label.picture', 0, 999);
    }
    checkRobot(c, scene.robot, catalogue, scene.v === 2);
    checkPlace(c, scene.place, catalogue);
    checkRules(c, scene.rules, scene.mode);
    if (c.object(scene.pass, 'pass', ['timeLimit', 'minGap'])) {
      c.within(scene.pass.timeLimit, 'pass.timeLimit', LIMITS.timeLimit);
      c.within(scene.pass.minGap, 'pass.minGap', LIMITS.minGap);
    }
  }
  return { ok: c.issues.length === 0, issues: c.issues };
}

/** Opens scene text from a link or file. Returns { ok, scene, issues }. */
export function openSceneText(text, catalogue) {
  const fail = (code, params = {}) => ({ ok: false, scene: null, issues: [{ code, path: 'scene', params }] });
  if (typeof text !== 'string') return fail('WRONG_TYPE', { expected: 'text' });
  if (text.length > LIMITS.textBytes || new TextEncoder().encode(text).length > LIMITS.textBytes) {
    return fail('TOO_BIG', { maxBytes: LIMITS.textBytes });
  }
  let scene;
  try {
    scene = JSON.parse(text);
  } catch {
    return fail('NOT_READABLE');
  }
  const { ok, issues } = validateScene(scene, catalogue);
  return { ok, scene: ok ? scene : null, issues };
}

/** Text with keys in a fixed order, so equal scenes always give equal text. */
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (isObject(value)) return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  return JSON.stringify(value);
}

/** Identifies a creation. The label, mode and engine version are left out on purpose. */
export function sceneFingerprint(scene) {
  const { v, seed, robot, place, rules, pass } = scene;
  return new Sha256().text(canonical({ v, seed, robot, place, rules, pass })).hex();
}
