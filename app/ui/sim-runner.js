// Runs simulations in a Web Worker (with a 10-second timeout), or directly in Node tests.

import { runScene } from '../engine/index.js';

const WORKER_TIMEOUT_MS = 10_000;

let nextId = 1;

export function runInWorker(scene, catalogue) {
  if (typeof Worker === 'undefined') {
    return Promise.resolve(runScene(scene, catalogue));
  }

  return new Promise((resolve, reject) => {
    const workerUrl = new URL('../engine/worker.js', import.meta.url);
    const worker = new Worker(workerUrl, { type: 'module' });
    const id = nextId++;
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      worker.terminate();
      reject(new Error('Simulation timed out after 10 seconds.'));
    }, WORKER_TIMEOUT_MS);

    worker.onmessage = (event) => {
      if (settled || event.data?.id !== id) return;
      settled = true;
      clearTimeout(timer);
      worker.terminate();
      if (event.data.error) reject(new Error(event.data.error));
      else resolve(event.data.output);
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
