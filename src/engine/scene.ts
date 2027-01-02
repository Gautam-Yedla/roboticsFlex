// Opens and checks scene files. Scenes can come from strangers, so nothing is trusted.

import { mountLimits, movableParts, quarters } from './mounts';
import { PI } from './math';
import { Sha256 } from './sha256';
import { listPins } from './circuit';
import type { Catalogue, Issue, Scene, Workshop } from './types';

/** Nothing is known about it until it is checked. */
type Untrusted = any;
interface Range { min: number; max: number }

export const ENGINE_VERSION = '0.2.0';
/** Version 1: a ready-made robot. Version 2: a robot with a board, a driver and wires. */
export const SCENE_VERSION = 2;

/** Every range is { min, max }, ready for sliders. Plain numbers are the most allowed. */
export const LIMITS = {
  textBytes: 20 * 1024,
  boxes: 60,
  surfaces: 20,
  rules: 12,
  steps: { min: 1, max: 6 },
  /** Checks joined by "and" or "or". */
  checks: { min: 2, max: 3 },
  /** Either way; left is positive. */
  turnDeg: { min: 5, max: 360 },
  moveM: { min: 0.05, max: 5 },
  waitS: { min: 0.1, max: 30 },
  afterS: { min: 0.1, max: 180 },
  wires: 40,
  placeSize: { min: 1, max: 20 },
  timeLimit: { min: 1, max: 180 },
  minGap: { min: 0, max: 2 },
  /** Floor slope, degrees. Kept low enough to try safely with a book. */
  slope: { min: 1, max: 20 },
  terrain: 6,
  tape: 30,
  rise: { min: 0.05, max: 0.5 },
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

const isObject = (v: unknown): v is Record<string, Untrusted> => v !== null && typeof v === 'object' && !Array.isArray(v);
const has = (o: object, k: string) => Object.prototype.hasOwnProperty.call(o, k);

/** Field names come from strangers, so only harmless characters are passed on to the screens. */
const safeName = (key: string) => key.slice(0, 40).replace(/[^\w-]/g, '?');

class Checker {
  issues: Issue[] = [];

  add(code: string, path: string, params: Issue['params'] = {}): false {
    this.issues.push({ code, path, params });
    return false;
  }

  /** Checks that an object has every required key and no unknown ones. */
  object(value: Untrusted, path: string, required: string[], optional: string[] = []): boolean {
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

  number(value: Untrusted, path: string, min: number, max: number): boolean {
    if (typeof value !== 'number' || !Number.isFinite(value)) return this.add('WRONG_TYPE', path, { expected: 'number' });
    if (value < min || value > max) return this.add('OUT_OF_RANGE', path, { min, max });
    return true;
  }

  within(value: Untrusted, path: string, range: Range): boolean {
    return this.number(value, path, range.min, range.max);
  }

  integer(value: Untrusted, path: string, min: number, max: number): boolean {
    if (!this.number(value, path, min, max)) return false;
    return Number.isInteger(value) || this.add('WRONG_TYPE', path, { expected: 'whole number' });
  }

  list(value: Untrusted, path: string, max: number): boolean {
    if (!Array.isArray(value)) return this.add('WRONG_TYPE', path, { expected: 'list' });
    return value.length <= max || this.add('TOO_MANY', path, { max });
  }

  oneOf(value: Untrusted, path: string, options: string[]): boolean {
    return (typeof value === 'string' && options.includes(value)) || this.add('UNKNOWN_VALUE', path);
  }

  part(value: Untrusted, path: string, group: object): boolean {
    return (typeof value === 'string' && has(group, value)) || this.add('UNKNOWN_PART', path);
  }
}

/** Only call this when every part is known, because the parts decide which pins exist. */
function checkWires(c: Checker, robot: Untrusted, workshop: Workshop) {
  if (!c.list(robot.wires, 'robot.wires', LIMITS.wires)) return;
  const pins = listPins(robot, workshop);
  const seen = new Set<string>();
  robot.wires.forEach((wire: Untrusted, i: number) => {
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

const EXTRAS = ['caster', 'servo', 'line'] as const;

function checkMounts(c: Checker, robot: Untrusted, catalogue: Catalogue, wired: boolean) {
  const path = 'robot.mounts';
  if (!c.object(robot.mounts, path, [], movableParts(robot))) return;
  const chassis = (wired ? catalogue.workshop : catalogue).chassis[robot.chassis];
  for (const part of movableParts(robot)) {
    const mount = robot.mounts[part];
    if (mount === undefined || !c.object(mount, `${path}.${part}`, ['forward', 'left'], ['turn'])) continue;
    if (has(mount, 'turn')) {
      // A ready-made robot's sensor already looks three ways. A sensor cannot look backwards.
      // Only a sensor that looks one way, and is not on a servo, can be turned.
      const turnable = wired && !robot.servo && catalogue.workshop.sensors[robot.sensors[0]]?.directions.length === 1;
      const most = part !== 'sensor' ? 2 : turnable ? 1 : 0;
      if (!c.number(mount.turn, `${path}.${part}.turn`, -3.15, 3.15)) continue;
      if (Math.abs(mount.turn - quarters(mount.turn) * (PI / 2)) > 1e-9 || Math.abs(quarters(mount.turn)) > most) {
        c.add('UNKNOWN_VALUE', `${path}.${part}.turn`);
        continue;
      }
    }
    const limit = mountLimits(chassis, part, mount.turn);
    c.number(mount.forward, `${path}.${part}.forward`, -limit.forward - 1e-9, limit.forward + 1e-9);
    c.number(mount.left, `${path}.${part}.left`, -limit.left - 1e-9, limit.left + 1e-9);
  }
}

function checkRobot(c: Checker, robot: Untrusted, catalogue: Catalogue, wired: boolean) {
  const path = 'robot';
  const parts = (wired ? catalogue.workshop : catalogue) as unknown as Record<string, object>;
  const kinds = ['chassis', 'wheels', 'motor', 'battery', ...(wired ? ['board', 'driver'] : [])];
  if (!c.object(robot, path, ['body', ...kinds, 'sensors', 'load', ...(wired ? ['wires'] : [])], ['mounts', ...(wired ? EXTRAS : [])])) return;
  const before = c.issues.length;
  c.oneOf(robot.body, `${path}.body`, ['wheels']);
  for (const kind of kinds) c.part(robot[kind], `${path}.${kind}`, parts[kind]);
  if (c.list(robot.sensors, `${path}.sensors`, 1)) {
    robot.sensors.forEach((s: Untrusted, i: number) => c.part(s, `${path}.sensors[${i}]`, parts.sensors));
  }
  if (wired) {
    for (const extra of EXTRAS) if (has(robot, extra)) c.part(robot[extra], `${path}.${extra}`, parts[extra]);
    const chassis = catalogue.workshop.chassis[robot.chassis];
    // Four-wheel and tracked robots have no rear caster to choose.
    if (has(robot, 'caster') && (chassis?.motorsPerSide || chassis?.tracked)) c.add('UNKNOWN_FIELD', `${path}.caster`);
  }
  if (wired && c.issues.length === before) checkWires(c, robot, catalogue.workshop);
  if (has(robot, 'mounts') && c.issues.length === before) checkMounts(c, robot, catalogue, wired);
  const { load } = robot;
  if (load === null) return;
  if (!c.object(load, `${path}.load`, ['mass', 'length', 'width', 'height', 'base', 'forward'])) return;
  for (const [key, range] of Object.entries(LIMITS.load)) c.within(load[key], `${path}.load.${key}`, range);
}

function checkArea(c: Checker, area: Untrusted, path: string, place: Untrusted) {
  const inside = [c.number(area.x, `${path}.x`, 0, place.w), c.number(area.y, `${path}.y`, 0, place.h)];
  if (inside.includes(false)) return;
  c.number(area.w, `${path}.w`, 0.01, place.w);
  c.number(area.h, `${path}.h`, 0.01, place.h);
}

/** A turned box may have a corner outside the room before turning, so its middle is what must be inside. */
function checkTurned(c: Checker, box: Untrusted, path: string, place: Untrusted) {
  const longest = Math.max(place.w, place.h);
  const ok = [
    c.number(box.angle, `${path}.angle`, -6.3, 6.3),
    c.number(box.w, `${path}.w`, 0.01, longest),
    c.number(box.h, `${path}.h`, 0.01, longest),
    c.number(box.x, `${path}.x`, -longest, longest),
    c.number(box.y, `${path}.y`, -longest, longest),
  ];
  if (ok.includes(false)) return;
  c.number(box.x + box.w / 2, `${path}.x`, 0, place.w);
  c.number(box.y + box.h / 2, `${path}.y`, 0, place.h);
}

function checkTerrain(c: Checker, piece: Untrusted, path: string, place: Untrusted) {
  const ramp = isObject(piece) && piece.kind === 'ramp';
  if (!c.object(piece, path, ['x', 'y', 'w', 'h', 'kind', 'rise', ...(ramp ? ['dir'] : [])])) return;
  if (piece.kind !== 'ramp' && piece.kind !== 'platform') {
    c.add('UNKNOWN_VALUE', `${path}.kind`);
    return;
  }
  checkArea(c, piece, path, place);
  if (!c.within(piece.rise, `${path}.rise`, LIMITS.rise) || !ramp) return;
  if (!c.number(piece.dir, `${path}.dir`, -3.15, 3.15)) return;
  const quarter = piece.dir / 1.5707963267948966;
  if (Math.abs(quarter - Math.floor(quarter + 0.5)) > 1e-6) c.add('UNKNOWN_VALUE', `${path}.dir`);
  // The same limit as a sloped floor: 20 degrees.
  const run = Math.abs(Math.floor(quarter + 0.5)) % 2 === 0 ? piece.w : piece.h;
  if (piece.rise > run * 0.36398) c.add('OUT_OF_RANGE', `${path}.rise`, { max: Math.floor(run * 36.398) / 100 });
}

function checkPlace(c: Checker, place: Untrusted, catalogue: Catalogue) {
  const path = 'place';
  if (!c.object(place, path, ['pack', 'gravity', 'surface', 'w', 'h', 'boxes', 'surfaces', 'people', 'start', 'goal'], ['slope', 'terrain', 'tape'])) return;
  if (has(place, 'slope') && c.object(place.slope, `${path}.slope`, ['deg', 'dir'])) {
    c.within(place.slope.deg, `${path}.slope.deg`, LIMITS.slope);
    c.number(place.slope.dir, `${path}.slope.dir`, -6.3, 6.3);
  }
  if (typeof place.pack !== 'string' || !/^[a-z0-9-]{1,24}$/.test(place.pack)) c.add('UNKNOWN_VALUE', `${path}.pack`);
  c.within(place.gravity, `${path}.gravity`, LIMITS.gravity);
  c.part(place.surface, `${path}.surface`, catalogue.surfaces);
  const sized = [c.within(place.w, `${path}.w`, LIMITS.placeSize), c.within(place.h, `${path}.h`, LIMITS.placeSize)];
  if (sized.includes(false)) return;

  if (has(place, 'terrain') && c.list(place.terrain, `${path}.terrain`, LIMITS.terrain)) {
    if (has(place, 'slope')) c.add('NOT_SUPPORTED_YET', `${path}.terrain`);
    place.terrain.forEach((piece: Untrusted, i: number) => checkTerrain(c, piece, `${path}.terrain[${i}]`, place));
  }

  if (c.list(place.boxes, `${path}.boxes`, LIMITS.boxes)) {
    place.boxes.forEach((box: Untrusted, i: number) => {
      const p = `${path}.boxes[${i}]`;
      if (!c.object(box, p, ['x', 'y', 'w', 'h', 'kind'], ['angle'])) return;
      if (has(box, 'angle')) checkTurned(c, box, p, place);
      else checkArea(c, box, p, place);
      if (typeof box.kind !== 'string' || !/^[a-z0-9-]{1,24}$/.test(box.kind)) c.add('UNKNOWN_VALUE', `${p}.kind`);
    });
  }
  if (c.list(place.surfaces, `${path}.surfaces`, LIMITS.surfaces)) {
    place.surfaces.forEach((patch: Untrusted, i: number) => {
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
  if (has(place, 'tape') && c.list(place.tape, `${path}.tape`, LIMITS.tape)) {
    place.tape.forEach((tape: Untrusted, i: number) => {
      const p = `${path}.tape[${i}]`;
      if (!c.object(tape, p, ['x', 'y', 'w', 'h'], ['angle'])) return;
      if (has(tape, 'angle')) checkTurned(c, tape, p, place);
      else checkArea(c, tape, p, place);
    });
  }
  if (c.list(place.people, `${path}.people`, 5) && place.people.length > 0) c.add('NOT_SUPPORTED_YET', `${path}.people`);
  if (c.object(place.start, `${path}.start`, ['x', 'y', 'dir'], ['speed'])) {
    if (has(place.start, 'speed')) c.number(place.start.speed, `${path}.start.speed`, 0, LIMITS.speed.max);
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

const CHECK: Record<string, string[]> = { near: ['dir', 'dist'], far: ['dir', 'dist'], atGoal: [], onLine: [], after: ['seconds'] };
const WHEN: Record<string, string[]> = { ...CHECK, all: ['of'], any: ['of'], otherwise: [] };
const DO: Record<string, string[]> = { stop: [], goToGoal: ['speed'], forward: ['speed'], followLine: ['speed'], steps: ['steps'] };
const STEP: Record<string, string[]> = { stop: [], turn: ['deg'], move: ['metres', 'speed'], wait: ['seconds'] };

/** A card of one of the known kinds, with only its own fields. */
function card(c: Checker, value: Untrusted, kinds: Record<string, string[]>, path: string): boolean {
  if (!isObject(value) || typeof value.type !== 'string' || !has(kinds, value.type)) {
    c.add('UNKNOWN_CARD', path);
    return false;
  }
  return c.object(value, path, ['type', ...kinds[value.type]]);
}

function checkValues(c: Checker, value: Untrusted, path: string) {
  if (value.type === 'near' || value.type === 'far') {
    c.oneOf(value.dir, `${path}.dir`, ['front', 'left', 'right']);
    c.within(value.dist, `${path}.dist`, LIMITS.sensorDist);
  }
  if (value.type === 'after') c.within(value.seconds, `${path}.seconds`, LIMITS.afterS);
}

function checkSteps(c: Checker, steps: Untrusted, path: string) {
  if (!c.list(steps, path, LIMITS.steps.max)) return;
  if (steps.length < LIMITS.steps.min) c.add('OUT_OF_RANGE', path, { min: LIMITS.steps.min, max: LIMITS.steps.max });
  steps.forEach((step: Untrusted, i: number) => {
    const p = `${path}[${i}]`;
    if (!card(c, step, STEP, p)) return;
    if (step.type === 'turn') {
      // Either direction: the size of the turn is what is limited.
      c.within(typeof step.deg === 'number' ? Math.abs(step.deg) : step.deg, `${p}.deg`, LIMITS.turnDeg);
    }
    if (step.type === 'move') {
      c.within(step.metres, `${p}.metres`, LIMITS.moveM);
      c.within(step.speed, `${p}.speed`, LIMITS.speed);
    }
    if (step.type === 'wait') c.within(step.seconds, `${p}.seconds`, LIMITS.waitS);
  });
}

function checkRules(c: Checker, rules: Untrusted, mode: Untrusted) {
  if (!c.list(rules, 'rules', LIMITS.rules)) return;
  if (mode === 'challenge') {
    if (rules.length > 0) c.add('CHALLENGE_HAS_RULES', 'rules');
    return;
  }
  if (rules.length === 0) {
    c.add('NO_RULES', 'rules');
    return;
  }
  rules.forEach((rule: Untrusted, i: number) => {
    const p = `rules[${i}]`;
    if (!c.object(rule, p, ['when', 'do'])) return;
    const { when } = rule;
    const action = rule.do;
    if (card(c, when, WHEN, `${p}.when`)) {
      if (when.type !== 'all' && when.type !== 'any') checkValues(c, when, `${p}.when`);
      else if (c.list(when.of, `${p}.when.of`, LIMITS.checks.max)) {
        if (when.of.length < LIMITS.checks.min) c.add('OUT_OF_RANGE', `${p}.when.of`, { min: LIMITS.checks.min, max: LIMITS.checks.max });
        when.of.forEach((one: Untrusted, k: number) => {
          if (card(c, one, CHECK, `${p}.when.of[${k}]`)) checkValues(c, one, `${p}.when.of[${k}]`);
        });
      }
    }
    if (card(c, action, DO, `${p}.do`)) {
      if (action.type === 'steps') checkSteps(c, action.steps, `${p}.do.steps`);
      else if (has(action, 'speed')) c.within(action.speed, `${p}.do.speed`, LIMITS.speed);
    }
    const isLast = i === rules.length - 1;
    if (isObject(when) && (when.type === 'otherwise') !== isLast) c.add('OTHERWISE_MUST_BE_LAST', p);
  });
}

/** Checks a scene that is already an object. Returns { ok, issues }. */
export function validateScene(scene: Untrusted, catalogue: Catalogue): { ok: boolean; issues: Issue[] } {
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
      if (c.list(scene.label.words, 'label.words', 2)) scene.label.words.forEach((w: Untrusted, i: number) => c.integer(w, `label.words[${i}]`, 0, 999));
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
export function openSceneText(text: unknown, catalogue: Catalogue): { ok: boolean; scene: Scene | null; issues: Issue[] } {
  const fail = (code: string, params: Issue['params'] = {}) => ({ ok: false, scene: null, issues: [{ code, path: 'scene', params }] });
  if (typeof text !== 'string') return fail('WRONG_TYPE', { expected: 'text' });
  if (text.length > LIMITS.textBytes || new TextEncoder().encode(text).length > LIMITS.textBytes) {
    return fail('TOO_BIG', { maxBytes: LIMITS.textBytes });
  }
  let scene: Untrusted;
  try {
    scene = JSON.parse(text);
  } catch {
    return fail('NOT_READABLE');
  }
  const { ok, issues } = validateScene(scene, catalogue);
  return { ok, scene: ok ? scene : null, issues };
}

/** Text with keys in a fixed order, so equal scenes always give equal text. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (isObject(value)) return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  return JSON.stringify(value);
}

/** Identifies a creation. The label, mode and engine version are left out on purpose. */
export function sceneFingerprint(scene: Scene): string {
  const { v, seed, robot, place, rules, pass } = scene;
  return new Sha256().text(canonical({ v, seed, robot, place, rules, pass })).hex();
}
