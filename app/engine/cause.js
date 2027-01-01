// Names one main cause for a failed run. Returns a code with numbers; the screens supply the words.

import { castRay } from './geometry.js';
import { length } from './math.js';

/** Width of the opening in front of the part that was hit, measured across the robot. */
function openingWidth(run, place) {
  const { final, hit } = run;
  const reach = hit.rect.front + 0.02;
  const x = final.x + reach * final.cos;
  const y = final.y + reach * final.sin;
  const inBox = place.boxes.some((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  if (inBox || x < 0 || y < 0 || x > place.w || y > place.h) return null;
  return castRay(x, y, -final.sin, final.cos, place) + castRay(x, y, final.sin, -final.cos, place);
}

function causeOfHit(run, ghost, scene, robot) {
  const { brakeStart, hit } = run;
  const object = { hit: hit.type, boxIndex: hit.index, speedMs: run.speed };

  if (brakeStart && brakeStart.slid && ghost && ghost.outcome !== 'hit') {
    // Distance already covered, plus what the remaining speed still needed on this surface.
    const covered = length(run.final.x - brakeStart.x, run.final.y - brakeStart.y);
    const { grip } = run.surface;
    return {
      code: 'SLID_TOO_FAR',
      params: {
        ...object,
        brakingSpeedMs: brakeStart.speed,
        gapM: brakeStart.gapM,
        neededM: covered + (run.speed * run.speed) / (2 * grip * scene.place.gravity),
        grip,
      },
      fix: 'rules',
    };
  }
  const openingM = openingWidth(run, scene.place);
  if (openingM !== null && openingM < robot.width) {
    return {
      code: 'DOES_NOT_FIT',
      params: { ...object, openingM, robotWidthM: robot.width, chassisWidthM: robot.chassisWidth, part: hit.rect.part },
      fix: 'robot',
    };
  }
  if (openingM !== null) return { code: 'CLIPPED_THE_SIDE', params: { ...object, openingM, robotWidthM: robot.width }, fix: 'place' };
  if (brakeStart) {
    return { code: 'BRAKED_TOO_LATE', params: { ...object, brakingSpeedMs: brakeStart.speed, gapM: brakeStart.gapM }, fix: 'rules' };
  }
  return { code: 'DID_NOT_STOP', params: { ...object, rule: run.rule }, fix: 'rules' };
}

/** Faults in the wires or the battery. Null when the wiring is not to blame. */
export function findWiringCause(run, blame, circuit, robot) {
  if (blame) {
    const params = { ...blame.params };
    // When both motors have the same fault, say so once.
    const same = circuit.faults.filter((f) => f.code === blame.code && f.params.motor);
    if (same.length === 2) params.motor = 'both';
    return { code: blame.code, params, fix: 'wiring' };
  }
  if (run.outcome !== 'kept_restarting') return null;
  const { lowestV, highestA, restarts } = run.wired;
  return { code: 'BATTERY_TOO_WEAK', params: { lowestV, neededV: robot.electric.minV, currentA: highestA, restarts }, fix: 'robot' };
}

export function findCause(run, ghost, scene, robot) {
  switch (run.outcome) {
    case 'passed':
      return null;
    case 'hit':
      return causeOfHit(run, ghost, scene, robot);
    case 'tipped':
      return { code: 'TIPPED_OVER', params: { ...run.tip, balanceHeightM: robot.balanceHeight }, fix: 'robot' };
    case 'stopped_outside_goal':
      return { code: 'STOPPED_OUTSIDE_GOAL', params: { goalDistanceM: run.goalDistanceM, rule: run.rule }, fix: 'rules' };
    case 'too_close':
      return { code: 'TOO_CLOSE', params: { closestM: run.closestM, minGapM: scene.pass.minGap }, fix: 'rules' };
    default:
      return { code: 'OUT_OF_TIME', params: { timeLimitS: scene.pass.timeLimit, goalDistanceM: run.goalDistanceM }, fix: 'rules' };
  }
}
