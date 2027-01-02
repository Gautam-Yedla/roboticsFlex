// 50 ready-made robots and 30 wired ones, used to check that every browser gets the same result.

import { starters } from '../../parts/places';
import { catalogue } from '../../parts/catalogue';
import { wiringGuide, workshopStarters } from '../../parts/workshop';
import { initEngine, runScene } from '../../engine/index';
import type { Outcome, Scene, Wire } from '../../engine/index';
import { Sha256 } from '../../engine/sha256';

/** Small repeatable number generator (mulberry32). It uses whole-number steps only. */
function generator(seed: number) {
  let a = seed;
  return (low: number, high: number) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return low + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (high - low);
  };
}

type Loose = any;

function readyScenes(): Scene[] {
  const bases = Object.values(starters);
  return Array.from({ length: 50 }, (_, i) => {
    const pick = generator(i + 1);
    const scene: Loose = structuredClone(bases[i % bases.length]);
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

/** Correct wiring with up to two wires moved to another place. */
function wiredScenes(): Scene[] {
  return Array.from({ length: 30 }, (_, i) => {
    const pick = generator(1000 + i);
    const scene: Loose = structuredClone(workshopStarters.empty);
    const wires: Wire[] = structuredClone(wiringGuide);
    for (let n = i % 3; n > 0; n--) {
      const a = Math.floor(pick(8, 16));
      const b = Math.floor(pick(8, 16));
      [wires[a][1], wires[b][1]] = [wires[b][1], wires[a][1]];
    }
    scene.robot.wires = wires;
    scene.robot.battery = i % 7 === 0 ? 'aaWorn' : 'aaFresh';
    scene.place.start.dir = pick(-1, 1);
    scene.rules[1].do = { type: i % 2 ? 'forward' : 'goToGoal', speed: pick(0.2, 0.8) };
    return scene;
  });
}

export const deviceScenes = () => [...readyScenes(), ...wiredScenes()];

/** Runs all scenes and returns each run fingerprint plus one for the whole set. */
export async function runDeviceScenes(): Promise<{ runs: { outcome: Outcome; fingerprint: string }[]; combined: string }> {
  await initEngine();
  const runs = deviceScenes().map((scene) => {
    const output = runScene(scene, catalogue);
    if (!output.ok) throw new Error(`Test scene refused: ${JSON.stringify(output.issues)}`);
    return { outcome: output.result.outcome, fingerprint: output.fingerprints.run };
  });
  return { runs, combined: new Sha256().text(runs.map((r) => r.fingerprint).join('')).hex() };
}
