// One run, from start to finish. The same inputs always give the same steps.

import type { LineSense, Running } from './rules';
import { RobotBody } from './body';
import type { BodyState } from './body';
import { WiredDrive } from './drive';
import { castRay, clearance, findHit, contains } from './geometry';
import { EDGE, gravityAt, heightAt } from './terrain';
import { atan2, clamp, cos, length, sin } from './math';
import { checksOf, commandFor, pickRule, startSteps, stepCommand } from './rules';
import { Sha256 } from './sha256';
import type {
  Belief, Catalogue, Circuit, Command, Direction, Distances, Frame, Hit, Outcome, Place, Pose, RobotInfo, Run, Scene, Tip,
} from './types';

export const STEPS_PER_SECOND = 200;
const DT = 1 / STEPS_PER_SECOND;
const STEPS_PER_RULE_CHECK = 20; // rules are read 10 times a second
const STEPS_PER_FRAME = 10; // playback gets 20 frames a second
const STILL_STEPS = STEPS_PER_SECOND; // one second without moving ends the run
const STILL = 0.001; // m/s and rad/s; slower than this counts as not moving
const LEVEL = 0.01; // lean (as a slope) below which all wheels count as on the floor
const FALL_STEPS = 1.5 * STEPS_PER_SECOND; // after tipping, show the fall for at most this long
const NEARBY = 0.5; // m; a level robot with more space than this cannot touch anything before the next check
const FALLEN = 0.5; // upright value of a robot leaning 60 degrees

const LINE_EYE = 0.015; // m from the middle to each eye

/** The surface under a point. Later patches lie on top of earlier ones. */
export function surfaceAt(place: Place, x: number, y: number, catalogue: Catalogue): { kind: string; grip: number } {
  for (let i = place.surfaces.length - 1; i >= 0; i--) {
    const s = place.surfaces[i];
    if (x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.h) {
      return { kind: s.kind, grip: s.grip ?? catalogue.surfaces[s.kind].grip };
    }
  }
  return { kind: place.surface, grip: catalogue.surfaces[place.surface].grip };
}

/** Straight-line sensor: one narrow beam in each direction it covers. Elsewhere it reports its full range. */
function readSensors(robot: RobotInfo, { x, y, cos: c, sin: s }: Pose, place: Place): Distances | null {
  if (robot.sensorRange === 0) return null;
  const half = robot.width / 2;
  const mount = robot.sensorMount;
  /** A moved sensor looks from where it is; otherwise from the edge of the robot on that side. */
  const from = (atX: number, atY: number): [number, number] =>
    (mount ? [x + mount.forward * c - mount.left * s, y + mount.forward * s + mount.left * c] : [atX, atY]);
  const beam = (direction: Direction, fromX: number, fromY: number, dx: number, dy: number) => {
    if (!robot.sensorDirections.includes(direction)) return robot.sensorFar ?? robot.sensorRange;
    const clear = Math.min(robot.sensorRange, castRay(fromX, fromY, dx, dy, place));
    const seen = place.terrain ? Math.min(clear, groundInBeam(fromX, fromY, dx, dy, clear)) : clear;
    // A short-range sensor says "far" rather than its own range when nothing is there.
    return robot.sensorFar && seen >= robot.sensorRange ? robot.sensorFar : seen;
  };
  // How far along a beam the ground rises up into it. The beam leans as the robot does.
  function groundInBeam(fromX: number, fromY: number, dx: number, dy: number, limit: number): number {
    const reach = robot.wheelBase / 2;
    const lean = (heightAt(place, x + dx * reach, y + dy * reach) - heightAt(place, x - dx * reach, y - dy * reach)) / robot.wheelBase;
    const level = heightAt(place, x, y) + robot.wheelRadius + 0.06;
    const behind = (fromX - x) * dx + (fromY - y) * dy;
    for (let d = 0; d < limit; d += 0.02) {
      if (heightAt(place, fromX + dx * d, fromY + dy * d) >= level + lean * (d + behind)) return d;
    }
    return limit;
  }
  return {
    front: beam('front', ...from(x + robot.front * c, y + robot.front * s), c, s),
    left: beam('left', ...from(x - half * s, y + half * c), -s, c),
    right: beam('right', ...from(x + half * s, y - half * c), s, -c),
  };
}

/** The two eyes of the line sensor, just under the front edge. */
function readLine(robot: RobotInfo, { x, y, cos: c, sin: s }: Pose, place: Place): LineSense {
  const ahead = robot.blocks[0].length / 2;
  const sees = (aside: number) => (place.tape ?? []).some((tape) => contains(tape, x + ahead * c - aside * s, y + ahead * s + aside * c));
  return { left: sees(LINE_EYE), right: sees(-LINE_EYE) };
}

/** Which way the balance point has passed the wheels, or null while the robot can still settle back. */
function tippingWay(
  { support, balanceHeight, balanceLeft }: RobotInfo, s: BodyState, downForward: number, downLeft: number,
): 'braking' | 'startingUp' | 'turning' | null {
  // `down` is the pull along the floor compared with the pull into it: zero on a level floor.
  const passed = (lean: number, distance: number, down: number) =>
    (lean + s.upright * down) * balanceHeight > distance * Math.max(s.upright - lean * down, 0);
  if (passed(s.leanForward, support.front, downForward)) return 'braking';
  if (passed(-s.leanForward, support.back, -downForward)) return 'startingUp';
  if (passed(s.leanLeft, support.side - balanceLeft, downLeft) || passed(-s.leanLeft, support.side + balanceLeft, -downLeft)) return 'turning';
  return null;
}

/** Which wheels are off the floor, by the same names. Null when the robot stands level. */
function leaningWay(s: BodyState): 'braking' | 'startingUp' | 'turning' | null {
  if (length(s.leanForward, s.leanLeft) < LEVEL) return null;
  if (Math.abs(s.leanLeft) > Math.abs(s.leanForward)) return 'turning';
  return s.leanForward > 0 ? 'braking' : 'startingUp';
}

interface Options { belief?: Belief | null; circuit?: Circuit | null; fingerprint?: boolean }

/**
 * `belief` changes the physics for a ghost:
 * 'brakes-always-work' gives unlimited grip; 'load-height-does-not-matter' keeps the real grip.
 * No ghost can tip, so each one shows a single wrong idea.
 *
 * `circuit` is the user's wiring, for robots that have it.
 * `fingerprint: false` saves time for a run that is only compared with another.
 */
export function simulate(scene: Scene, robot: RobotInfo, catalogue: Catalogue, { belief = null, circuit = null, fingerprint = true }: Options = {}): Run {
  const { place, rules, pass } = scene;
  const { start, goal } = place;
  const body = new RobotBody(robot, place, { cos: cos(start.dir), sin: sin(start.dir), speed: !circuit || circuit.ready ? start.speed : 0 }, DT, belief === null);
  try {
    return runSteps();
  } finally {
    body.free();
  }

  function runSteps(): Run {
    const wired = circuit && robot.electric ? new WiredDrive(robot, robot.electric, circuit) : null;
    const canStart = !circuit || circuit.ready;
    const hash = new Sha256();
    const frames: Frame[] = [];
    const totalSteps = Math.floor(pass.timeLimit * STEPS_PER_SECOND);

    let state = body.state();
    let command: Command = { speed: 0, turn: 0 };
    let rule = -1;
    let sensors: Distances | null = null;
    let line: LineSense | null = null;
    let running: Running | null = null;
    // A robot waiting for a timer is not finished.
    const lastTimer = Math.max(0, ...rules.flatMap((r) => checksOf(r.when).map((c) => (c.type === 'after' ? c.seconds : 0))));
    // With its wires wrong, the servo leaves the sensor looking ahead.
    const seeing = circuit && robot.servo && !circuit.servoWorks ? { ...robot, sensorDirections: ['front' as const] } : robot;
    let surface = surfaceAt(place, state.x, state.y, catalogue);
    let still = 0;
    let sliding = false;
    let brakeStart: Run['brakeStart'] = null; // where the robot last began to brake to a stop
    let space = 0; // to the nearest thing, at the last check
    let closest = Infinity;
    let peak = { braking: 0, startingUp: 0, turning: 0 }; // hardest push since the wheels last left the floor
    let tip: Tip | null = null;
    let hit: Hit | null = null;
    let fallSteps = 0;
    let outcome: Outcome | null = null;
    let step = 0;

    if (!canStart) outcome = 'did_not_start';
    else if (robot.fallsOver) {
      outcome = 'tipped';
      tip = { during: 'standing' };
    }

    const wheels = (s: BodyState) => [[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([f, side]) => {
      const ahead = (f * robot.wheelBase) / 2;
      const across = (side * robot.trackWidth) / 2;
      return heightAt(place, s.x + ahead * s.cos - across * s.sin, s.y + ahead * s.sin + across * s.cos);
    });
    let heights = place.terrain ? wheels(state) : null;
    let ramp: Run['ramp'] = null;

    const isAtGoal = () => length(goal.x - state.x, goal.y - state.y) <= goal.r;
    const speedNow = () => length(state.forward, state.sideways);
    const heading = () => atan2(state.sin, state.cos);
    const addFrame = () => {
      frames.push({
        t: step / STEPS_PER_SECOND,
        x: state.x, y: state.y, z: state.z, qx: state.qx, qy: state.qy, qz: state.qz, qw: state.qw,
        dir: heading(),
        speed: speedNow(),
        rule,
        ...(running ? { step: running.at } : {}),
        surface: surface.kind,
        sensors,
        sliding,
        battery: wired && canStart ? wired.batteryV : null,
        chipOn: wired && canStart && wired.chipOn,
        motors: wired && { ...wired.power },
      });
    };

    for (; !outcome && step < totalSteps; step++) {
      if (!tip && step % STEPS_PER_RULE_CHECK === 0) {
        space = clearance(robot, state, place);
        closest = Math.min(closest, space);
      }
      if (tip || (wired && !wired.chipOn)) {
        command = { speed: 0, turn: 0 };
        running = null; // a chip that loses power starts its program again
      }
      else if (step % STEPS_PER_RULE_CHECK === 0) {
        sensors = circuit && !circuit.sensorWorks ? null : readSensors(seeing, state, place);
        line = robot.line && (!circuit || circuit.lineWorks) ? readLine(robot, state, place) : null;
        const moving = { x: state.x, y: state.y, dir: heading(), speed: speedNow(), turn: state.turn };
        // A sequence under way goes on; the rules are checked again once it is finished.
        let next = running ? stepCommand(running, moving, robot.topSpeed) : null;
        if (!next) {
          running = null;
          rule = pickRule(rules, { sensors, atGoal: isAtGoal(), line, time: step / STEPS_PER_SECOND });
          const action = rules[rule].do;
          if (action.type === 'steps') {
            running = startSteps(rule, action.steps, moving);
            next = stepCommand(running, moving, robot.topSpeed);
            if (!next) running = null;
            next ??= { speed: 0, turn: 0 };
          } else next = commandFor(action, moving, goal, robot.topSpeed, line);
        }
        command = next;
        if (command.speed > 0) brakeStart = null;
        else if (!brakeStart && speedNow() > STILL) {
          brakeStart = { x: state.x, y: state.y, speed: speedNow(), gapM: sensors ? sensors.front : null, slid: false };
        }
      }
      if (step % STEPS_PER_FRAME === 0) addFrame();

      surface = surfaceAt(place, state.x, state.y, catalogue);
      const pull = gravityAt(place, state.x, state.y);
      if (place.terrain) {
        body.setGravity(pull);
        if (pull.rampDeg) ramp = { deg: pull.rampDeg, x: pull.x, y: pull.y, into: pull.into };
      }
      const gripLimit = belief === 'brakes-always-work' ? Infinity : surface.grip * pull.into * (robot.grip ?? 1);
      // The slope's pull, as the robot sees it.
      const pullForward = pull.x * state.cos + pull.y * state.sin;
      const pullLeft = -pull.x * state.sin + pull.y * state.cos;

      // What the wheels try to do: reach the wanted speed and turn, and stop sideways movement.
      let along: number;
      let turnChange: number;
      let exact: boolean; // is this the push that gives exactly the wanted speed?
      sliding = false;
      if (wired) {
        const pushed = wired.step(command, state.forward, state.turn, gripLimit, DT, pullForward);
        along = pushed.along;
        turnChange = pushed.turn - state.turn;
        sliding = pushed.sliding;
        exact = pushed.holding;
      } else {
        const wanted = (command.speed - state.forward) / DT;
        // The wheels give what is wanted, less what the slope already gives.
        along = clamp(wanted - pullForward, -robot.maxBrake, robot.maxDrive);
        exact = along === wanted - pullForward;
        const most = (Math.min(robot.maxDrive, gripLimit) / (robot.trackWidth / 2)) * DT;
        turnChange = clamp(command.turn - state.turn, -most, most);
      }
      let sideways = -state.sideways / DT - pullLeft;

      // The surface can only deliver so much. Beyond that, the robot slides.
      const demand = length(along, sideways);
      if (demand > gripLimit) {
        along *= gripLimit / demand;
        sideways *= gripLimit / demand;
        sliding = true;
      }
      if (sliding && brakeStart) brakeStart.slid = true;

      // A robot that is already falling is left to fall.
      if (!tip) {
        const level = length(state.leanForward, state.leanLeft) < LEVEL;
        const before = level ? { braking: 0, startingUp: 0, turning: 0 } : peak;
        peak = {
          braking: Math.max(before.braking, -along),
          startingUp: Math.max(before.startingUp, along),
          turning: Math.max(before.turning, Math.abs(sideways)),
        };
        body.push(state, along, sideways, turnChange, { along: exact && !sliding, sideways: !sliding }, DT);
      }
      body.step();
      state = body.state();

      if (fingerprint) {
        hash.number(state.x).number(state.y).number(state.z).number(state.qx).number(state.qy).number(state.qz).number(state.qw);
        hash.number(state.forward).number(state.sideways).number(rule);
        if (running) hash.number(running.at);
        if (wired) hash.number(wired.batteryV);
      }

      if (heights && !tip) {
        const now = wheels(state);
        const up = now.some((h, i) => h - heights![i] > EDGE);
        const down = now.some((h, i) => heights![i] - h > EDGE);
        heights = now;
        if (up) {
          hit = { type: 'edge', index: null, rect: robot.rects[0] };
          outcome = 'hit';
          continue;
        }
        if (down) {
          outcome = 'fell';
          continue;
        }
      }

      if (tip) {
        fallSteps += 1;
        // On a slope a falling robot can roll a long way; the room's walls end the fall.
        if (state.upright < FALLEN || fallSteps >= FALL_STEPS || (place.slope && findHit(robot, state, place))) outcome = 'tipped';
        continue;
      }
      hit = space < NEARBY || leaningWay(state) ? body.findHit() : null;
      if (hit) {
        outcome = 'hit';
        // Only the lean made it touch: standing level, it would still be clear.
        const leaning = leaningWay(state);
        if (leaning && !findHit(robot, state, place)) {
          tip = { during: leaning, neededMs2: peak[leaning], tipsAtMs2: robot.tipLimits[leaning] };
        }
        continue;
      }
      const down = (x: number, y: number) => (pull.x * x + pull.y * y) / pull.into;
      const way = belief ? null : tippingWay(robot, state, down(state.cos, state.sin), down(-state.sin, state.cos));
      if (way) {
        tip = { during: way, neededMs2: peak[way], tipsAtMs2: robot.tipLimits[way] };
        continue;
      }
      if (wired && wired.gaveUp) {
        outcome = 'kept_restarting';
        continue;
      }
      const waiting = running?.steps[running.at]?.type === 'wait' || step / STEPS_PER_SECOND < lastTimer;
      still = !waiting && speedNow() < STILL && Math.abs(state.turn) < STILL && state.rocking < 10 * STILL ? still + 1 : 0;
      if (still >= STILL_STEPS) outcome = isAtGoal() ? 'passed' : 'stopped_outside_goal';
    }

    if (!outcome) outcome = tip ? 'tipped' : 'out_of_time';
    closest = hit ? 0 : Math.min(closest, clearance(robot, state, place));
    if (outcome === 'passed' && closest < pass.minGap) outcome = 'too_close';
    addFrame();
    hash.text(outcome);

    return {
      outcome,
      hit,
      tip,
      frames,
      final: { x: state.x, y: state.y, cos: state.cos, sin: state.sin, dir: heading() },
      speed: speedNow(),
      rule,
      brakeStart,
      surface,
      ramp,
      durationS: step / STEPS_PER_SECOND,
      closestM: closest,
      goalDistanceM: length(goal.x - state.x, goal.y - state.y),
      fingerprint: fingerprint ? hash.hex() : '',
      wired: wired && { wrong: wired.wrong, restarts: wired.restarts, lowestV: wired.lowestV, highestA: wired.highestA },
    };
  }
}
