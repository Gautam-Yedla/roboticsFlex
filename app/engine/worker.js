// Runs scenes away from the page, so the screen stays smooth.
// Send { id, scene, catalogue }. Receive { id, output } or { id, error }.

import { runScene } from './index.js';

self.onmessage = ({ data }) => {
  const { id, scene, catalogue } = data;
  try {
    self.postMessage({ id, output: runScene(scene, catalogue) });
  } catch (error) {
    self.postMessage({ id, error: String(error && error.message) });
  }
};
