// Runs a scene. This is the only part that needs Rapier, the physics engine, which is large.

import { initEngine } from './body';
import { findCause, findWiringCause } from './cause';
import { checkScene } from './check';
import { CORRECT_DRIVE, readCircuit } from './circuit';
import { length } from './math';
import { checksOf } from './rules';
import { ENGINE_VERSION, sceneFingerprint } from './scene';
import { simulate } from './simulate';
import { isWired } from './types';
import type { Belief, Catalogue, Circuit, Fault, RobotInfo, Run, RunOutput, Scene, Summary } from './types';

export { initEngine };

const SAME_PLACE = 0.01; // m; two runs that end closer than this, in the same way, count as equal

const isSameEnd = (a: Run, b: Run) => a.outcome === b.outcome && length(a.final.x - b.final.x, a.final.y - b.final.y) < SAME_PLACE;

function summary(run: Run): Summary {
  return {
    outcome: run.outcome,
    stop: { x: run.final.x, y: run.final.y, dir: run.final.dir },
    durationS: run.durationS,
    closestM: run.closestM,
    goalDistanceM: run.goalDistanceM,
  };
}

/** A ghost shows what the user may have believed. It appears only when it changes the result. */
function findGhost(
  scene: Scene, robot: RobotInfo, catalogue: Catalogue, real: Run, circuit: Circuit | null,
): { belief: Belief; run: Run } | null {
  let belief: Belief | null = null;
  if (real.tip && real.tip.during === 'standing') return null; // caused by load position, not height
  if (real.tip) belief = 'load-height-does-not-matter';
  else if (real.brakeStart && real.brakeStart.slid) belief = 'brakes-always-work';
  if (!belief) return null;

  const run = simulate(scene, robot, catalogue, { belief, circuit, fingerprint: false });
  return isSameEnd(run, real) ? null : { belief, run };
}

/**
 * A wiring fault is blamed only if the run would have ended differently without it.
 * So the run is repeated with the motors, then the sensor, wired correctly.
 */
function findBlame(scene: Scene, robot: RobotInfo, catalogue: Catalogue, real: Run, circuit: Circuit): Fault | null {
  const { faults } = circuit;
  if (!circuit.ready) return faults.find((f) => f.stopsRun) || null;
  const sensorFaults = faults.filter((f) => ['SENSOR_NOT_CONNECTED', 'SERVO_NOT_CONNECTED', 'LINE_NOT_CONNECTED'].includes(f.code)
    || ['sensor', 'servo', 'line'].includes(f.params.part as string));
  const motorFaults = faults.filter((f) => !sensorFaults.includes(f));
  const repeat = (fixed: Partial<Circuit>) => simulate(scene, robot, catalogue, { circuit: { ...circuit, ...fixed }, fingerprint: false });
  // Runs are slow on a phone, so none is repeated when it cannot come out differently.
  const wrongMotor = (run: Run) => motorFaults.find((f) => run.wired && run.wired.wrong[f.params.motor as 'left' | 'right']) || null;
  const usesSensor = scene.rules.some(({ when, do: action }) => action.type === 'followLine' || checksOf(when).some((c) =>
    ((c.type === 'near' || c.type === 'far') && robot.sensorDirections.includes(c.dir)) || c.type === 'onLine'));
  const allWorking = { sensorWorks: true, servoWorks: true, lineWorks: true };

  const motor = wrongMotor(real);
  if (motor && !isSameEnd(repeat({ drive: CORRECT_DRIVE }), real)) return motor;
  if (sensorFaults.length === 0 || !usesSensor) return null;
  const withSensor = repeat(allWorking);
  if (!isSameEnd(withSensor, real)) return sensorFaults[0];
  // Two faults can hide each other.
  const hidden = wrongMotor(withSensor);
  return hidden && !isSameEnd(repeat({ drive: CORRECT_DRIVE, ...allWorking }), real) ? hidden : null;
}

/** Runs a scene. Returns { ok: false, issues } or the full result described in docs/04-engine-contract.md. Needs initEngine() first. */
export function runScene(scene: Scene, catalogue: Catalogue): RunOutput {
  const check = checkScene(scene, catalogue);
  const issues = [...check.issues];
  if (check.ok && scene.mode === 'challenge') issues.push({ code: 'NO_RULES', path: 'rules', params: {} });
  const { robot, warnings } = check;
  if (issues.length > 0 || !robot) return { ok: false, issues };

  const circuit = isWired(scene.robot) ? readCircuit(scene.robot, catalogue.workshop) : null;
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
