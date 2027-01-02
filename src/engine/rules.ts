// Rule cards: read from top to bottom, first match wins.

import { PI, atan2, clamp, length, wrapAngle } from './math';
import type { Action, Check, Command, Direction, Distances, Place, Rule, Step, Warning, When } from './types';

/** What each eye of the line sensor sees. */
export interface LineSense { left: boolean; right: boolean }
interface Sense { sensors: Distances | null; atGoal: boolean; line?: LineSense | null; time?: number }

const TURN_SPEED = 1.5; // rad/s, design value
const FACING = 0.2; // rad; beyond this the robot turns on the spot first
const ARRIVED = 0.05; // m
const LINE_TURN = 2.5; // rad/s, design value
// Sequence steps, all design values.
const TURN_LEAST = 0.4; // rad/s, as it closes on the angle
const TURNED = 0.05; // rad
const MOVE_LEAST = 0.08; // m/s
const MOVED = 0.01; // m
const STOP_TICKS = 50; // a robot still rolling after 5 s, say on a slope, goes on to the next step
const STOPPED = 0.01; // m/s and rad/s

/** The single things a condition checks. */
export const checksOf = (when: When): Check[] =>
  (when.type === 'otherwise' ? [] : when.type === 'all' || when.type === 'any' ? when.of : [when]);

function holds(check: Check, sense: Sense): boolean {
  if (check.type === 'near') return sense.sensors !== null && sense.sensors[check.dir] < check.dist;
  if (check.type === 'far') return sense.sensors !== null && sense.sensors[check.dir] > check.dist;
  if (check.type === 'atGoal') return sense.atGoal;
  if (check.type === 'after') return (sense.time ?? 0) >= check.seconds;
  return Boolean(sense.line && (sense.line.left || sense.line.right));
}

function matches(when: When, sense: Sense): boolean {
  if (when.type === 'otherwise') return true;
  if (when.type === 'all') return when.of.every((check) => holds(check, sense));
  if (when.type === 'any') return when.of.some((check) => holds(check, sense));
  return holds(when, sense);
}

const speedsOf = (action: Action) =>
  (action.type === 'steps' ? action.steps.flatMap((s) => (s.type === 'move' ? [s.speed] : [])) : action.type === 'stop' ? [] : [action.speed]);

export function pickRule(rules: Rule[], sense: Sense): number {
  return rules.findIndex((rule) => matches(rule.when, sense));
}

/** Turns an action into wheel commands: forward speed and turning speed. */
export function commandFor(
  action: Exclude<Action, { type: 'steps' }>, state: { x: number; y: number; dir: number }, goal: Place['goal'], topSpeed: number,
  line: LineSense | null = null,
): Command {
  if (action.type === 'stop') return { speed: 0, turn: 0 };
  const speed = Math.min(action.speed, topSpeed);
  if (action.type === 'forward') return { speed, turn: 0 };
  if (action.type === 'followLine') {
    if (!line) return { speed: 0, turn: 0 };
    // Steer towards the eye that still sees the tape.
    if (line.left === line.right) return { speed, turn: 0 };
    return { speed: speed * 0.4, turn: line.left ? LINE_TURN : -LINE_TURN };
  }

  const dx = goal.x - state.x;
  const dy = goal.y - state.y;
  if (length(dx, dy) < ARRIVED) return { speed: 0, turn: 0 };
  const off = wrapAngle(atan2(dy, dx) - state.dir);
  const turn = clamp(4 * off, -TURN_SPEED, TURN_SPEED);
  return Math.abs(off) > FACING ? { speed: 0, turn } : { speed, turn };
}

/** A sequence under way: which rule, which step, and what that step has done so far. */
export interface Running { rule: number; steps: Step[]; at: number; ticks: number; turned: number; dir: number; x: number; y: number; boost: number }
export interface Moving { x: number; y: number; dir: number; speed: number; turn: number }

export const startSteps = (rule: number, steps: Step[], state: Moving): Running =>
  ({ rule, steps, at: 0, ticks: 0, turned: 0, boost: 0, dir: state.dir, x: state.x, y: state.y });

/**
 * Called once at each rule check. Gives the wheel command for the step in hand, moving to the next
 * step when one is finished. Returns null when the whole sequence is finished.
 */
export function stepCommand(running: Running, state: Moving, topSpeed: number): Command | null {
  running.turned += wrapAngle(state.dir - running.dir);
  running.dir = state.dir;
  while (running.at < running.steps.length) {
    const step = running.steps[running.at];
    if (step.type === 'turn') {
      const left = (step.deg * PI) / 180 - running.turned;
      if (Math.abs(left) > TURNED) {
        running.ticks += 1;
        // A robot that drags can stick short of the angle, so it pushes harder until it moves again.
        if (running.ticks > 3 && Math.abs(state.turn) < 0.1) running.boost += 0.1;
        return { speed: 0, turn: (left < 0 ? -1 : 1) * Math.min(TURN_SPEED, clamp(4 * Math.abs(left), TURN_LEAST, TURN_SPEED) + running.boost) };
      }
    } else if (step.type === 'move') {
      const left = step.metres - length(state.x - running.x, state.y - running.y);
      if (left > MOVED) {
        running.ticks += 1;
        // Slows near the end, so it does not run past.
        return { speed: Math.min(step.speed, topSpeed, Math.max(MOVE_LEAST, 2.5 * left)), turn: 0 };
      }
    } else if (step.type === 'wait') {
      if (running.ticks < Math.floor(step.seconds * 10 + 0.5)) {
        running.ticks += 1;
        return { speed: 0, turn: 0 };
      }
    } else if (running.ticks < STOP_TICKS && (state.speed > STOPPED || Math.abs(state.turn) > STOPPED)) {
      running.ticks += 1;
      return { speed: 0, turn: 0 };
    }
    running.at += 1;
    running.ticks = 0;
    running.turned = 0;
    running.boost = 0;
    running.x = state.x;
    running.y = state.y;
  }
  return null;
}

/** Warnings shown before a run. Returns codes with card numbers, never sentences. */
export function checkRules(rules: Rule[], sensorDirections: Direction[], topSpeed: number, hasLine = false): Warning[] {
  const warnings: Warning[] = [];
  const seen = { front: 0, left: 0, right: 0, atGoal: false };
  rules.forEach(({ when, do: action }, rule) => {
    if (when.type === 'near') {
      if (when.dist <= seen[when.dir]) warnings.push({ code: 'NEVER_REACHED', rule });
      seen[when.dir] = Math.max(seen[when.dir], when.dist);
    }
    const checks = checksOf(when);
    if (checks.some((c) => (c.type === 'near' || c.type === 'far') && !sensorDirections.includes(c.dir))) warnings.push({ code: 'NEEDS_SENSOR', rule });
    if (when.type === 'atGoal') {
      if (seen.atGoal) warnings.push({ code: 'NEVER_REACHED', rule });
      seen.atGoal = true;
    }
    if ((checks.some((c) => c.type === 'onLine') || action.type === 'followLine') && !hasLine) warnings.push({ code: 'NEEDS_LINE_SENSOR', rule });
    if (speedsOf(action).some((speed) => speed > topSpeed)) warnings.push({ code: 'FASTER_THAN_ROBOT', rule, params: { topSpeedMs: topSpeed } });
  });
  const moves = (a: Action) => (a.type === 'steps' ? a.steps.some((s) => s.type === 'move') : a.type !== 'stop');
  if (!rules.some((r) => moves(r.do))) warnings.push({ code: 'NEVER_MOVES', rule: null });
  // "Go to the goal" stops by itself when it arrives.
  // After a sequence the rules are checked again, so it does not stop the robot for good.
  if (rules.every((r) => r.do.type === 'forward' || r.do.type === 'followLine' || r.do.type === 'steps')) {
    warnings.push({ code: 'NEVER_STOPS', rule: null });
  }
  return warnings;
}
