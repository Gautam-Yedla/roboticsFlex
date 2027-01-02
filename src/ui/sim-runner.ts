// Runs the real Rapier3D simulation in a Web Worker (with 10 s timeout), or directly in Vitest/Node.

import type { Catalogue, RunOutput, Scene } from '../engine/types';

const WORKER_TIMEOUT_MS = 30_000;
let nextId = 1;

export async function runSimulation(scene: Scene, catalogue: Catalogue): Promise<RunOutput> {
  if (typeof Worker === 'undefined') {
    // Loaded here so the page does not carry the physics: in a browser the worker does the run.
    const { initEngine, runScene } = await import('../engine/run');
    await initEngine();
    return runScene(scene, catalogue);
  }

  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../engine/worker.ts', import.meta.url), { type: 'module' });
    const id = nextId++;
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      worker.terminate();
      reject(new Error('Simulation timed out after 10 seconds.'));
    }, WORKER_TIMEOUT_MS);

    worker.onmessage = (event: MessageEvent<{ id: number; output?: RunOutput; error?: string }>) => {
      if (settled || event.data?.id !== id) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      if (event.data.error) reject(new Error(event.data.error));
      else if (event.data.output) resolve(event.data.output);
    };

    worker.onerror = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      reject(new Error(err?.message || 'Worker error'));
    };

    worker.postMessage({ id, scene, catalogue });
  });
}
