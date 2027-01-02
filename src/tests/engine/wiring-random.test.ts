// Random wirings: the engine must never crash, and every failure must have a reason.

import { assert, beforeAll, test } from 'vitest';

import { catalogue } from '../../parts/catalogue';
import { wiringGuide, workshop, workshopStarters } from '../../parts/workshop';
import { initEngine, listPins, runScene } from '../../engine/index';
import type { Wire } from '../../engine/index';

beforeAll(initEngine);

const run = (edit: (s: any) => void) => {
  const scene: any = structuredClone(workshopStarters.empty);
  scene.robot.wires = structuredClone(wiringGuide);
  edit(scene);
  const output = runScene(scene, catalogue);
  if (!output.ok) assert.fail(JSON.stringify(output.issues));
  return output;
};

test('300 random wirings never crash, and every failure has a reason', () => {
  let seed = 7;
  const next = (n: number) => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    return Math.floor((seed / 4294967296) * n);
  };
  const pins = Object.keys(listPins(workshopStarters.empty.robot as any, workshop));
  let drove = 0;
  for (let i = 0; i < 300; i++) {
    const { result, frames } = run((s) => {
      s.pass.timeLimit = 4;
      const wires: Wire[] = s.robot.wires;
      for (let n = 1 + next(3); n > 0; n--) {
        if (i % 2 === 0) {
          // Swap the far ends of two signal wires, or of two motor wires.
          const first = next(2) ? 4 : 8;
          const [a, b] = [wires[first + next(4)], wires[first + next(4)]];
          [a[1], b[1]] = [b[1], a[1]];
        } else {
          // Move one wire end anywhere.
          const wire = wires[next(wires.length)];
          const to = pins[next(pins.length)];
          const taken = wires.some((w) => w !== wire && w.includes(wire[0]) && w.includes(to));
          if (to !== wire[0] && !taken) wire[1] = to;
        }
      }
    });
    if (frames.length > 1) drove += 1;
    assert.strictEqual(result.cause === null, result.passed);
    for (const f of frames) {
      for (const n of [f.x, f.y, f.z, f.qx, f.qy, f.qz, f.qw, f.dir, f.speed, f.battery ?? 0]) assert.ok(Number.isFinite(n));
    }
  }
  assert.ok(drove > 150, `only ${drove} robots started`);
}, 30000);
