// One run, from start to finish. The same inputs always give the same steps.

import { clamp, cos, length, sin, wrapAngle } from './math.js';
import { castRay, clearance, findHit } from './geometry.js';
import { commandFor, pickRule } from './rules.js';
import { Sha256 } from './sha256.js';
import { WiredDrive } from './drive.js';

export const STEPS_PER_SECOND = 200;
const DT = 1 / STEPS_PER_SECOND;
const STEPS_PER_RULE_CHECK = 20; // rules are read 10 times a second
const STEPS_PER_FRAME = 10; // playback gets 20 frames a second
const STILL_STEPS = STEPS_PER_SECOND; // one second without moving ends the run

/** The surface under a point. Later patches lie on top of earlier ones. */
export function surfaceAt(place, x, y, catalogue) {
  for (let i = place.surfaces.length - 1; i >= 0; i--) {
    const s = place.surfaces[i];
    if (x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) {
      return { kind: s.kind, grip: s.kind === 'measured' ? s.grip : catalogue.surfaces[s.kind].grip };
    }
  }
  return { kind: place.surface, grip: catalogue.surfaces[place.surface].grip };
}

/** Straight-line sensor: one narrow beam in each direction it covers. Elsewhere it reports its full range. */
function readSensors(robot, state, place) {
  if (robot.sensorRange === 0) return null;
  const { x, y, cos: c, sin: s } = state;
  const half = robot.width / 2;
  const beam = (direction, fromX, fromY, dx, dy) =>
    robot.sensorDirections.includes(direction) ? Math.min(robot.sensorRange, castRay(fromX, fromY, dx, dy, place)) : robot.sensorRange;
  return {
    front: beam('front', x + robot.front * c, y + robot.front * s, c, s),
    left: beam('left', x - half * s, y + half * c, -s, c),
    right: beam('right', x + half * s, y - half * c, s, -c),
  };
}

function findTip(robot, along, sideways) {
  const { tipLimits } = robot;
  if (-along > tipLimits.braking) return { during: 'braking', neededMs2: -along, tipsAtMs2: tipLimits.braking };
  if (along > tipLimits.startingUp) return { during: 'startingUp', neededMs2: along, tipsAtMs2: tipLimits.startingUp };
  if (Math.abs(sideways) > tipLimits.turning) {
    return { during: 'turning', neededMs2: Math.abs(sideways), tipsAtMs2: tipLimits.turning };
  }
  return null;
}

/**
 * `belief` changes the physics for a ghost:
 * 'brakes-always-work' gives unlimited grip; 'load-height-does-not-matter' keeps the real grip.
 * No ghost can tip, so each one shows a single wrong idea.
 *
 * `circuit` is the user's wiring, for robots that have it.
 */
export function simulate(scene, robot, catalogue, { belief = null, circuit = null } = {}) {
  const { place, rules, pass } = scene;
  const { start, goal } = place;
  const state = { x: start.x, y: start.y, dir: wrapAngle(start.dir), vx: 0, vy: 0, turn: 0, cos: 0, sin: 0 };
  state.cos = cos(state.dir);
  state.sin = sin(state.dir);

  const hash = new Sha256();
  const frames = [];
  const totalSteps = Math.floor(pass.timeLimit * STEPS_PER_SECOND);
  let command = { speed: 0, turn: 0 };
  let rule = -1;
  let sensors = null;
  let surface = surfaceAt(place, state.x, state.y, catalogue);
  let still = 0;
  let sliding = false;
  let brakeStart = null; // where the robot last began to brake to a stop
  let closest = Infinity;
  const wired = circuit ? new WiredDrive(robot, circuit) : null;
  let end = null;
  if (circuit && !circuit.ready) end = { outcome: 'did_not_start' };
  else if (robot.fallsOver) end = { outcome: 'tipped', tip: { during: 'standing' } };
  let step = 0;

  const isAtGoal = () => length(goal.x - state.x, goal.y - state.y) <= goal.r;
  const speedNow = () => length(state.vx, state.vy);
  const addFrame = () => {
    frames.push({
      t: step / STEPS_PER_SECOND,
      x: state.x,
      y: state.y,
      dir: state.dir,
      speed: speedNow(),
      rule,
      surface: surface.kind,
      sensors,
      battery: wired && circuit.ready ? wired.batteryV : null,
      sliding,
      ...(wired && { chipOn: circuit.ready && wired.chipOn, motors: { ...wired.power } }),
    });
  };

  for (; !end && step < totalSteps; step++) {
    if (wired && !wired.chipOn) command = { speed: 0, turn: 0 };
    else if (step % STEPS_PER_RULE_CHECK === 0) {
      sensors = circuit && !circuit.sensorWorks ? null : readSensors(robot, state, place);
      rule = pickRule(rules, { sensors, atGoal: isAtGoal() });
      const action = rules[rule].do;
      command = commandFor(action, state, goal, robot.topSpeed);
      if (command.speed > 0) brakeStart = null;
      else if (!brakeStart && speedNow() > 0) {
        brakeStart = { x: state.x, y: state.y, speed: speedNow(), gapM: sensors ? sensors.front : null, slid: false };
      }
      closest = Math.min(closest, clearance(robot, state, place));
    }
    if (step % STEPS_PER_FRAME === 0) addFrame();

    surface = surfaceAt(place, state.x, state.y, catalogue);
    const gripLimit = belief === 'brakes-always-work' ? Infinity : surface.grip * place.gravity;

    let pushed = null;
    if (wired) {
      pushed = wired.step(command, state.vx * state.cos + state.vy * state.sin, state.turn, gripLimit, DT);
      state.turn = pushed.turn;
    } else {
      // Turning speed changes gradually, limited by the motors and the grip.
      const turnChange = (Math.min(robot.maxDrive, gripLimit) / (robot.trackWidth / 2)) * DT;
      state.turn += clamp(command.turn - state.turn, -turnChange, turnChange);
    }
    state.dir = wrapAngle(state.dir + state.turn * DT);
    state.cos = cos(state.dir);
    state.sin = sin(state.dir);

    // What the wheels try to do: reach the wanted speed, and stop sideways movement.
    const forward = state.vx * state.cos + state.vy * state.sin;
    const sidewaysSpeed = -state.vx * state.sin + state.vy * state.cos;
    const wanted = (command.speed - forward) / DT;
    let along = pushed ? pushed.along : clamp(wanted, -robot.maxBrake, robot.maxDrive);
    let sideways = -sidewaysSpeed / DT;

    // The surface can only deliver so much. Beyond that, the robot slides.
    const demand = length(along, sideways);
    sliding = demand > gripLimit;
    if (sliding) {
      along *= gripLimit / demand;
      sideways *= gripLimit / demand;
    }
    if (pushed && pushed.sliding) sliding = true;
    if (sliding && brakeStart) brakeStart.slid = true;

    const tip = belief ? null : findTip(robot, along, sideways);

    const ax = along * state.cos - sideways * state.sin;
    const ay = along * state.sin + sideways * state.cos;
    const vx = state.vx + ax * DT;
    const vy = state.vy + ay * DT;
    state.x += ((state.vx + vx) / 2) * DT;
    state.y += ((state.vy + vy) / 2) * DT;
    state.vx = vx;
    state.vy = vy;
    if ((wired || command.speed === 0) && speedNow() < 1e-9) {
      state.vx = 0;
      state.vy = 0;
    }
    if (wired && Math.abs(state.turn) < 1e-9) state.turn = 0;

    hash.number(state.x).number(state.y).number(state.dir).number(state.vx).number(state.vy).number(rule);
    if (wired) hash.number(wired.batteryV);

    if (tip) {
      end = { outcome: 'tipped', tip };
      continue;
    }
    const hit = findHit(robot, state, place);
    if (hit) {
      end = { outcome: 'hit', hit };
      continue;
    }
    if (wired && wired.gaveUp) {
      end = { outcome: 'kept_restarting' };
      continue;
    }
    still = state.vx === 0 && state.vy === 0 && state.turn === 0 ? still + 1 : 0;
    if (still >= STILL_STEPS) end = { outcome: isAtGoal() ? 'passed' : 'stopped_outside_goal' };
  }

  if (!end) end = { outcome: 'out_of_time' };
  if (end.outcome === 'hit') closest = 0;
  else closest = Math.min(closest, clearance(robot, state, place));
  if (end.outcome === 'passed' && closest < pass.minGap) end = { outcome: 'too_close' };
  addFrame();
  hash.text(end.outcome);

  return {
    ...end,
    frames,
    final: state,
    speed: speedNow(),
    rule,
    brakeStart,
    surface,
    durationS: step / STEPS_PER_SECOND,
    closestM: closest,
    goalDistanceM: length(goal.x - state.x, goal.y - state.y),
    fingerprint: hash.hex(),
    wired: wired && { wrong: wired.wrong, restarts: wired.restarts, lowestV: wired.lowestV, highestA: wired.highestA },
  };
}
