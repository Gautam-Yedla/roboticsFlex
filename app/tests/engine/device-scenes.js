// 50 varied scenes used to check that every browser gets the same result.

import { starters } from '../../parts/places.js';
import { catalogue } from '../../parts/catalogue.js';
import { runScene } from '../../engine/index.js';
import { Sha256 } from '../../engine/sha256.js';

/** Small repeatable number generator (mulberry32). It uses whole-number steps only. */
function generator(seed) {
  let a = seed;
  return (low, high) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return low + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (high - low);
  };
}

export function deviceScenes() {
  const bases = Object.values(starters);
  return Array.from({ length: 50 }, (_, i) => {
    const pick = generator(i + 1);
    const scene = structuredClone(bases[i % bases.length]);
    scene.seed = i;
    scene.place.start.dir = pick(-3, 3);
    scene.place.start.y += pick(-0.3, 0.3);
    scene.place.gravity = pick(1.6, 12);
    scene.robot.load.mass = pick(0, 12);
    scene.robot.load.forward = pick(-0.05, 0.05);
    scene.rules[0].when.dist = pick(0.1, 0.6);
    scene.rules[2].do.speed = pick(0.2, 1.5);
    scene.place.surfaces.push({ x: 1, y: 0.5, w: 1.5, h: 2, kind: 'measured', grip: pick(0.03, 0.8) });
    scene.pass.timeLimit = 30;
    return scene;
  });
}

/** Runs all scenes and returns each run fingerprint plus one for the whole set. */
export function runDeviceScenes() {
  const runs = deviceScenes().map((scene) => {
    const output = runScene(scene, catalogue);
    if (!output.ok) throw new Error(`Test scene refused: ${JSON.stringify(output.issues)}`);
    return { outcome: output.result.outcome, fingerprint: output.fingerprints.run };
  });
  return { runs, combined: new Sha256().text(runs.map((r) => r.fingerprint).join('')).hex() };
}
