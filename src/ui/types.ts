export type DepthLevel = 'young' | 'junior' | 'maker' | 'pro';
export type TabId = 'place' | 'build' | 'wiring' | 'rules' | 'predict' | 'run' | 'checks';
export type CameraMode = 'top' | 'side' | 'orbit';

export interface GroupGuess {
  playerIndex: number;
  x: number;
  y: number;
  label: string;
}
