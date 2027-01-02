// Checks a scene before a run. No physics is needed, so screens can call this at any time.

import { findHit } from './geometry';
import { cos, sin } from './math';
import { checkRobot as robotWarnings } from './robot';
import { checkRules as ruleWarnings } from './rules';
import { validateScene } from './scene';
import type { Catalogue, Issue, RobotInfo, Scene, Warning } from './types';

/** Checks everything before a run. `issues` stop a run; `warnings` do not. */
export function checkScene(
  scene: Scene, catalogue: Catalogue,
): { ok: boolean; issues: Issue[]; warnings: Warning[]; robot: RobotInfo | null } {
  const { ok, issues } = validateScene(scene, catalogue);
  if (!ok) return { ok, issues, warnings: [], robot: null };

  const { place, rules } = scene;
  const { info, warnings } = robotWarnings(scene.robot, catalogue, place.gravity, place.surface);
  const pose = { ...place.start, cos: cos(place.start.dir), sin: sin(place.start.dir) };
  if (findHit(info, pose, place)) issues.push({ code: 'START_IS_BLOCKED', path: 'place.start', params: {} });
  return {
    ok: issues.length === 0,
    issues,
    warnings: [...warnings, ...(rules.length > 0 ? ruleWarnings(rules, info.sensorDirections, info.topSpeed, info.line) : [])],
    robot: info,
  };
}
