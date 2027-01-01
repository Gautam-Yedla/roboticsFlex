// The engine's public face. Screens should import only from this file or use worker.js.

import { describeRobot, checkRobot as robotWarnings } from './robot.js';
import { checkRules as ruleWarnings } from './rules.js';
import { findHit } from './geometry.js';
import { cos, length, sin } from './math.js';
import { findCause, findWiringCause } from './cause.js';
import { CORRECT_DRIVE, readCircuit } from './circuit.js';
import { simulate } from './simulate.js';
import { ENGINE_VERSION, LIMITS, SCENE_VERSION, openSceneText, sceneFingerprint, validateScene } from './scene.js';

export { ENGINE_VERSION, LIMITS, SCENE_VERSION, openSceneText, sceneFingerprint, validateScene };

const SAME_PLACE = 0.01; // m; two runs that end closer than this, in the same way, count as equal

/** Checks everything before a run. `issues` stop a run; `warnings` do not. */
export function checkScene(scene, catalogue) {
  const { ok, issues } = validateScene(scene, catalogue);
  if (!ok) return { ok, issues, warnings: [], robot: null };

  const { place, rules } = scene;
  const { info, warnings } = robotWarnings(scene.robot, catalogue, place.gravity, place.surface);
  const pose = { ...place.start, cos: cos(place.start.dir), sin: sin(place.start.dir) };
  if (findHit(info, pose, place)) issues.push({ code: 'START_IS_BLOCKED', path: 'place.start', params: {} });
  return {
    ok: issues.length === 0,
    issues,
    warnings: [...warnings, ...(rules.length > 0 ? ruleWarnings(rules, info.sensorDirections, info.topSpeed) : [])],
    robot: info,
  };
}

/**
 * Looks at the wires of a robot, for the "Switch on" step. Returns { ready, faults }.
 * The scene must already be valid.
 */
export function checkWiring(scene, catalogue) {
  if (!scene.robot.wires) return { ready: true, faults: [] };
  const { ready, faults } = readCircuit(scene.robot, catalogue.workshop);
  return { ready, faults };
}

const isSameEnd = (a, b) => a.outcome === b.outcome && length(a.final.x - b.final.x, a.final.y - b.final.y) < SAME_PLACE;

function summary(run) {
  return {
    outcome: run.outcome,
    stop: { x: run.final.x, y: run.final.y, dir: run.final.dir },
    durationS: run.durationS,
    closestM: run.closestM,
    goalDistanceM: run.goalDistanceM,
  };
}

/** A ghost shows what the user may have believed. It appears only when it changes the result. */
function findGhost(scene, robot, catalogue, real, circuit) {
  let belief = null;
  if (real.outcome === 'tipped' && real.tip.during === 'standing') return null; // caused by load position, not height
  if (real.outcome === 'tipped') belief = 'load-height-does-not-matter';
  else if (real.brakeStart && real.brakeStart.slid) belief = 'brakes-always-work';
  if (!belief) return null;

  const run = simulate(scene, robot, catalogue, { belief, circuit });
  return isSameEnd(run, real) ? null : { belief, run };
}

/**
 * A wiring fault is blamed only if the run would have ended differently without it.
 * So the run is repeated with the motors, then the sensor, wired correctly.
 */
function findBlame(scene, robot, catalogue, real, circuit) {
  const { faults } = circuit;
  if (!circuit.ready) return faults.find((f) => f.stopsRun);
  const sensorFaults = faults.filter((f) => f.code === 'SENSOR_NOT_CONNECTED' || f.params.part === 'sensor');
  const motorFaults = faults.filter((f) => !sensorFaults.includes(f));
  const changes = (fixed) => !isSameEnd(simulate(scene, robot, catalogue, { circuit: { ...circuit, ...fixed } }), real);

  if (motorFaults.length > 0 && changes({ drive: CORRECT_DRIVE })) {
    return motorFaults.find((f) => real.wired.wrong[f.params.motor]) || motorFaults[0];
  }
  if (sensorFaults.length > 0 && changes({ sensorWorks: true })) return sensorFaults[0];
  // Two faults can hide each other.
  if (motorFaults.length > 0 && sensorFaults.length > 0 && changes({ drive: CORRECT_DRIVE, sensorWorks: true })) return motorFaults[0];
  return null;
}

/** Runs a scene. Returns { ok: false, issues } or the full result described in docs/04-engine-contract.md. */
export function runScene(scene, catalogue) {
  const check = checkScene(scene, catalogue);
  const issues = [...check.issues];
  if (check.ok && scene.mode === 'challenge') issues.push({ code: 'NO_RULES', path: 'rules', params: {} });
  if (issues.length > 0) return { ok: false, issues };

  const { robot, warnings } = check;
  const circuit = scene.robot.wires ? readCircuit(scene.robot, catalogue.workshop) : null;
  const real = simulate(scene, robot, catalogue, { circuit });
  const blame = circuit && real.outcome !== 'passed' ? findBlame(scene, robot, catalogue, real, circuit) : null;
  const wiringCause = findWiringCause(real, blame, circuit, robot);
  const ghost = wiringCause ? null : findGhost(scene, robot, catalogue, real, circuit);

  return {
    ok: true,
    engine: ENGINE_VERSION,
    warnings,
    frames: real.frames,
    result: {
      passed: real.outcome === 'passed',
      ...summary(real),
      cause: wiringCause || findCause(real, ghost && ghost.run, scene, robot),
    },
    ghost: ghost && { belief: ghost.belief, frames: ghost.run.frames, result: summary(ghost.run) },
    fingerprints: { scene: sceneFingerprint(scene), run: real.fingerprint },
  };
}
