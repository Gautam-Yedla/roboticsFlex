// Runs scenes away from the page, so the screen stays smooth.
// Send a WorkerRequest. Receive { id, output } or { id, error }.

import { initEngine, runScene } from './index';
import type { Catalogue, RunOutput, Scene } from './types';

export interface WorkerRequest { id: number; scene: Scene; catalogue: Catalogue }
export type WorkerReply = { id: number; output: RunOutput } | { id: number; error: string };

const reply = (message: WorkerReply) => postMessage(message);

onmessage = async ({ data }: MessageEvent<WorkerRequest>) => {
  const { id, scene, catalogue } = data;
  try {
    await initEngine();
    reply({ id, output: runScene(scene, catalogue) });
  } catch (error) {
    reply({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
