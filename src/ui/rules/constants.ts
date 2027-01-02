import type { Action, Check, Step } from '../../engine/types';

export const VIEWS = ['designer', 'python', 'flowchart'] as const;
export type View = (typeof VIEWS)[number];
export const CANVASES = ['canvas', 'states'] as const;
export type CanvasKind = (typeof CANVASES)[number];
export type Tool = 'select' | 'pan' | 'delete';
export const TOOLS: Tool[] = ['select', 'pan', 'delete'];
export const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5];
export const PLAY_SPEEDS = [0.5, 1, 2, 4];

export const DIRS = ['front', 'left', 'right'] as const;
export const NEAR = 0.35;
export const NEW_CHECKS: Record<Check['type'], Check> = {
  near: { type: 'near', dir: 'front', dist: NEAR },
  far: { type: 'far', dir: 'right', dist: 0.6 },
  atGoal: { type: 'atGoal' },
  onLine: { type: 'onLine' },
  after: { type: 'after', seconds: 5 },
};
export const CHECK_TYPES = Object.keys(NEW_CHECKS) as Check['type'][];
export const NEW_STEPS: Record<Step['type'], Step> = {
  stop: { type: 'stop' },
  turn: { type: 'turn', deg: 90 },
  move: { type: 'move', metres: 0.5, speed: 0.4 },
  wait: { type: 'wait', seconds: 1 },
};
export const STEP_TYPES = Object.keys(NEW_STEPS) as Step['type'][];
export const NEW_ACTIONS: Record<Exclude<Action['type'], 'steps'>, Action> = {
  stop: { type: 'stop' },
  forward: { type: 'forward', speed: 0.5 },
  goToGoal: { type: 'goToGoal', speed: 0.5 },
  followLine: { type: 'followLine', speed: 0.25 },
};
export const DRIVE_TYPES = Object.keys(NEW_ACTIONS) as (keyof typeof NEW_ACTIONS)[];

export type BlockGroup = 'sensors' | 'decisions' | 'actions' | 'timers' | 'logic' | 'templates';
export type Block =
  | { group: 'sensors'; id: 'front' | 'left' | 'right' | 'goal' | 'line' }
  | { group: 'decisions'; id: 'closer' | 'farther' }
  | { group: 'actions'; id: 'stop' | 'forward' | 'goToGoal' | 'followLine' | 'turnLeft' | 'turnRight' | 'move' }
  | { group: 'timers'; id: 'after' | 'wait' }
  | { group: 'logic'; id: 'and' | 'or' }
  | { group: 'templates'; id: 'avoid' | 'target' | 'explore' | 'wall' };

const group = <G extends BlockGroup>(name: G, ids: Extract<Block, { group: G }>['id'][]) => ids.map((id) => ({ group: name, id }) as Block);
export const BLOCKS: Record<BlockGroup, Block[]> = {
  sensors: group('sensors', ['front', 'left', 'right', 'goal', 'line']),
  decisions: group('decisions', ['closer', 'farther']),
  actions: group('actions', ['stop', 'forward', 'goToGoal', 'followLine', 'turnLeft', 'turnRight', 'move']),
  timers: group('timers', ['after', 'wait']),
  logic: group('logic', ['and', 'or']),
  templates: group('templates', ['avoid', 'target', 'explore', 'wall']),
};
export const BLOCK_GROUPS = Object.keys(BLOCKS) as BlockGroup[];
