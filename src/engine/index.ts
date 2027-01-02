// The engine's public face. Screens should import only from this file or use worker.ts.

import { readCircuit } from './circuit';
import { ENGINE_VERSION, LIMITS, SCENE_VERSION, openSceneText, sceneFingerprint, validateScene } from './scene';
import { isWired } from './types';
import type { Catalogue, Fault, Scene } from './types';

export type * from './types';
export { isWired } from './types';
export { listPins } from './circuit';
export { assembleScene, assemblyOf, listParts, missingParts } from './assemble';
export type { Assembly, PartChoice, Slot } from './assemble';
export { MOUNTED_PARTS, defaultMount, footprint, mountLimits, mountOf, movableParts, overlaps, quarters } from './mounts';
export { installProgram, makeProgram } from './program';
export type { ProgramLine } from './program';
export { checkScene } from './check';
export { initEngine, runScene } from './run';
export { ENGINE_VERSION, LIMITS, SCENE_VERSION, openSceneText, sceneFingerprint, validateScene };

/**
 * Looks at the wires of a robot, for the "Switch on" step. Returns { ready, faults }.
 * The scene must already be valid.
 */
export function checkWiring(scene: Scene, catalogue: Catalogue): { ready: boolean; faults: Fault[] } {
  if (!isWired(scene.robot)) return { ready: true, faults: [] };
  const { ready, faults } = readCircuit(scene.robot, catalogue.workshop);
  return { ready, faults };
}

export { heightAt, rampDegrees } from './terrain';
export { checksOf } from './rules';
