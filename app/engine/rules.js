// Rule cards: read from top to bottom, first match wins.

import { atan2, clamp, length, wrapAngle } from './math.js';

const TURN_SPEED = 1.5; // rad/s, design value
const FACING = 0.2; // rad; beyond this the robot turns on the spot first
const ARRIVED = 0.05; // m

function matches(when, sense) {
  if (when.type === 'near') return sense.sensors !== null && sense.sensors[when.dir] < when.dist;
  if (when.type === 'atGoal') return sense.atGoal;
  return true;
}

export function pickRule(rules, sense) {
  return rules.findIndex((rule) => matches(rule.when, sense));
}

/** Turns an action into wheel commands: forward speed and turning speed. */
export function commandFor(action, state, goal, topSpeed) {
  if (action.type === 'stop') return { speed: 0, turn: 0 };
  const speed = Math.min(action.speed, topSpeed);
  if (action.type === 'forward') return { speed, turn: 0 };

  const dx = goal.x - state.x;
  const dy = goal.y - state.y;
  if (length(dx, dy) < ARRIVED) return { speed: 0, turn: 0 };
  const off = wrapAngle(atan2(dy, dx) - state.dir);
  const turn = clamp(4 * off, -TURN_SPEED, TURN_SPEED);
  return Math.abs(off) > FACING ? { speed: 0, turn } : { speed, turn };
}

/** Warnings shown before a run. Returns codes with card numbers, never sentences. */
export function checkRules(rules, sensorDirections, topSpeed) {
  const warnings = [];
  const seen = { front: 0, left: 0, right: 0, atGoal: false };
  rules.forEach(({ when, do: action }, rule) => {
    if (when.type === 'near') {
      if (when.dist <= seen[when.dir]) warnings.push({ code: 'NEVER_REACHED', rule });
      seen[when.dir] = Math.max(seen[when.dir], when.dist);
      if (!sensorDirections.includes(when.dir)) warnings.push({ code: 'NEEDS_SENSOR', rule });
    }
    if (when.type === 'atGoal') {
      if (seen.atGoal) warnings.push({ code: 'NEVER_REACHED', rule });
      seen.atGoal = true;
    }
    if (action.speed > topSpeed) warnings.push({ code: 'FASTER_THAN_ROBOT', rule, params: { topSpeedMs: topSpeed } });
  });
  if (rules.every((r) => r.do.type === 'stop')) warnings.push({ code: 'NEVER_MOVES', rule: null });
  // "Go to the goal" stops by itself when it arrives.
  if (rules.every((r) => r.do.type === 'forward')) warnings.push({ code: 'NEVER_STOPS', rule: null });
  return warnings;
}
