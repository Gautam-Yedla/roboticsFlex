// Names one main cause for a failed run. Returns a code with numbers; the screens supply the words.

import { castRay, contains } from './geometry';
import { length } from './math';
import { gravityOn } from './slope';
import type { Cause, Circuit, Fault, Hit, Place, RobotInfo, Run, Scene } from './types';

/** Width of the opening in front of the part that was hit, measured across the robot. */
function openingWidth(run: Run, hit: Hit, place: Place): number | null {
  const { final } = run;
  const reach = hit.rect.front + 0.02;
  const x = final.x + reach * final.cos;
  const y = final.y + reach * final.sin;
  const inBox = place.boxes.some((b) => contains(b, x, y));
  if (inBox || x < 0 || y < 0 || x > place.w || y > place.h) return null;
  return castRay(x, y, -final.sin, final.cos, place) + castRay(x, y, final.sin, -final.cos, place);
}

/** How fast the surface can slow a robot heading this way: less on the way down a slope. */
function stoppingOn(place: Place, grip: number, cos: number, sin: number): number {
  const pull = gravityOn(place);
  return Math.max(grip * pull.into - (pull.x * cos + pull.y * sin), 0.01);
}

/** A slope too steep for the motors or the grip, whatever the rules say. */
function causeOfSlope(run: Run, scene: Scene, robot: RobotInfo): Cause | null {
  const { slope, start, goal } = scene.place;
  const ramp = run.ramp;
  if ((!slope && !ramp) || run.outcome === 'passed' || run.outcome === 'tipped' || run.outcome === 'kept_restarting') return null;
  const pull = ramp ?? gravityOn(scene.place);
  const deg = ramp ? Math.floor(ramp.deg + 0.5) : slope!.deg;
  const steep = length(pull.x, pull.y);
  const size = length(goal.x - start.x, goal.y - start.y) || 1;
  const uphill = -(pull.x * (goal.x - start.x) + pull.y * (goal.y - start.y)) / size;
  const grip = run.surface.grip * pull.into;
  const params = { slopeDeg: deg, neededMs2: steep };
  if (uphill > 0 && Math.min(robot.maxDrive, grip) <= uphill) {
    return { code: 'COULD_NOT_CLIMB', params: { ...params, hasMs2: Math.min(robot.maxDrive, grip), grippy: grip < robot.maxDrive ? 'no' : 'yes' }, fix: grip < robot.maxDrive ? 'place' : 'robot' };
  }
  if (Math.min(robot.maxBrake, grip) <= steep) {
    return { code: 'COULD_NOT_HOLD', params: { ...params, hasMs2: Math.min(robot.maxBrake, grip) }, fix: grip < robot.maxBrake ? 'place' : 'robot' };
  }
  return null;
}

function causeOfHit(run: Run, hit: Hit, ghost: Run | null, scene: Scene, robot: RobotInfo): Cause {
  const { brakeStart } = run;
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
        neededM: covered + (run.speed * run.speed) / (2 * stoppingOn(scene.place, grip, run.final.cos, run.final.sin)),
        grip,
      },
      fix: 'rules',
    };
  }
  const openingM = openingWidth(run, hit, scene.place);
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
export function findWiringCause(run: Run, blame: Fault | null, circuit: Circuit | null, robot: RobotInfo): Cause | null {
  if (blame) {
    const params = { ...blame.params };
    // When both motors have the same fault, say so once.
    const same = (circuit ? circuit.faults : []).filter((f) => f.code === blame.code && f.params.motor);
    if (same.length === 2) params.motor = 'both';
    return { code: blame.code, params, fix: 'wiring' };
  }
  if (run.outcome !== 'kept_restarting' || !run.wired || !robot.electric) return null;
  const { lowestV, highestA, restarts } = run.wired;
  return { code: 'BATTERY_TOO_WEAK', params: { lowestV, neededV: robot.electric.minV, currentA: highestA, restarts }, fix: 'robot' };
}

export function findCause(run: Run, ghost: Run | null, scene: Scene, robot: RobotInfo): Cause | null {
  const slope = scene.place.slope;
  const cause = causeOfSlope(run, scene, robot) ?? causeOnFloor(run, ghost, scene, robot);
  return cause && slope ? { ...cause, params: { ...cause.params, slopeDeg: slope.deg } } : cause;
}

function causeOnFloor(run: Run, ghost: Run | null, scene: Scene, robot: RobotInfo): Cause | null {
  if (run.outcome === 'fell') return { code: 'FELL_OFF_EDGE', params: { speedMs: run.speed }, fix: 'rules' };
  if (run.hit?.type === 'edge') return { code: 'HIT_RAMP_SIDE', params: { speedMs: run.speed }, fix: 'place' };
  if (run.hit && run.tip) {
    const params = { ...run.tip, balanceHeightM: robot.balanceHeight, hit: run.hit.type, boxIndex: run.hit.index };
    return { code: 'LEANED_INTO_IT', params, fix: 'robot' };
  }
  if (run.hit) return causeOfHit(run, run.hit, ghost, scene, robot);
  switch (run.outcome) {
    case 'passed':
      return null;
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
