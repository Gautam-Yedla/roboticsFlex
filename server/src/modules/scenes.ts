// The server checks every scene and robot with the same code as the app. Nothing sent to it is trusted.

import { openSceneText, validateScene } from '../../../src/engine/scene';
import { isWired } from '../../../src/engine/types';
import type { Scene } from '../../../src/engine/types';
import { catalogue } from '../../../src/parts/catalogue';
import { starters } from '../../../src/parts/places';
import { ApiError } from '../errors';

const invalid = () => new ApiError(422, 'INVALID_SCENE', 'That place or robot cannot be opened.');

/** Returns the scene if it passes every check, including the size limit. */
export function checkedScene(value: unknown): Scene {
  const result = openSceneText(JSON.stringify(value), catalogue);
  if (!result.ok || !result.scene) throw invalid();
  return result.scene;
}

/** A robot is checked by putting it in a room that is known to be good. */
export function checkRobot(robot: unknown): void {
  let ok = false;
  try {
    const version = isWired(robot as Scene['robot']) ? 2 : 1;
    ok = validateScene({ ...starters.kitchen, v: version, robot }, catalogue).ok;
  } catch {
    ok = false;
  }
  if (!ok) throw invalid();
}
