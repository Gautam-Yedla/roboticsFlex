import { LIMITS, checksOf } from '../../engine/index';
import type { Action, Check, Frame, Place, Rule, Scene, Step, When } from '../../engine/types';
import { TEXT } from '../../i18n/en';
import { missions } from '../../parts/missions';
import type { Mission } from '../../parts/missions';
import { NEAR, NEW_ACTIONS, NEW_CHECKS, NEW_STEPS } from './constants';
import type { Block } from './constants';

const T = TEXT.brain;

// --- words ---

export function checkText(c: Check): string {
  if (c.type === 'near') return T.check.near(T.dirs[c.dir], c.dist);
  if (c.type === 'far') return T.check.far(T.dirs[c.dir], c.dist);
  if (c.type === 'after') return T.check.after(c.seconds);
  return T.check[c.type];
}
export const whenText = (when: When) =>
  (when.type === 'otherwise' ? T.otherwise : checksOf(when).map(checkText).join(when.type === 'any' ? T.or : T.and));
export function stepText(s: Step): string {
  if (s.type === 'turn') return s.deg < 0 ? T.step.right(-s.deg) : T.step.left(s.deg);
  if (s.type === 'move') return T.step.move(s.metres, s.speed);
  return s.type === 'wait' ? T.step.wait(s.seconds) : T.step.stop;
}
export const actionLines = (a: Action): string[] =>
  (a.type === 'steps' ? a.steps.map(stepText) : [a.type === 'stop' ? T.step.stop : T.drive[a.type](a.speed)]);

// --- editing ---

const isElse = (rule: Rule | undefined) => rule?.when.type === 'otherwise';
const withElse = (rules: Rule[]): Rule[] =>
  (isElse(rules[rules.length - 1]) ? rules : [...rules, { when: { type: 'otherwise' }, do: { type: 'stop' } }]);

export const canAddRule = (rules: Rule[]) => withElse(rules).length < LIMITS.rules;

/** A new rule goes just above "otherwise", which stays last. Gives the rules and where it went. */
export function addRule(rules: Rule[], check: Check, action: Action = { type: 'stop' }): [Rule[], number] {
  const all = withElse(rules);
  const at = all.length - 1;
  return [[...all.slice(0, at), { when: { ...check }, do: structuredClone(action) }, all[at]], at];
}
export const moveRule = (rules: Rule[], i: number, by: -1 | 1): Rule[] => {
  const j = i + by;
  if (isElse(rules[i]) || j < 0 || j >= rules.length || isElse(rules[j])) return rules;
  const next = [...rules];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
};
export const removeRule = (rules: Rule[], i: number) => (isElse(rules[i]) ? rules : rules.filter((_, k) => k !== i));
export const replaceRule = (rules: Rule[], i: number, rule: Rule) => rules.map((r, k) => (k === i ? rule : r));

/** A turn, move or wait makes the action a sequence; driving ends one. */
export function addAction(action: Action, step: Step): Action {
  const steps = action.type === 'steps' ? action.steps : action.type === 'stop' ? [action] : [];
  return { type: 'steps', steps: [...steps, step].slice(0, LIMITS.steps.max) };
}

const joined = (checks: Check[], type: 'all' | 'any'): When => (checks.length === 1 ? checks[0] : { type, of: checks });
export const removeCheck = (when: When, i: number): When =>
  joined(checksOf(when).filter((_, k) => k !== i), when.type === 'any' ? 'any' : 'all');
export const replaceCheck = (when: When, i: number, check: Check): When =>
  joined(checksOf(when).map((c, k) => (k === i ? check : c)), when.type === 'any' ? 'any' : 'all');
export function addCheck(when: When, type: 'all' | 'any', check: Check = NEW_CHECKS.near): When {
  if (when.type === 'otherwise') return when;
  return { type, of: [...checksOf(when), { ...check }].slice(0, LIMITS.checks.max) };
}

/** What clicking a block does. Returns the new rules and the rule to select, or null if it cannot be used here. */
export function applyBlock(rules: Rule[], selected: number, block: Block): [Rule[], number] | null {
  const rule = rules[selected] as Rule | undefined;
  const put = (next: Rule): [Rule[], number] => [replaceRule(rules, selected, next), selected];
  if (block.group === 'templates') return [structuredClone(missions[block.id].rules), 0];
  if (block.group === 'sensors' || block.id === 'after') {
    if (!canAddRule(rules)) return null;
    const check = block.id === 'goal' ? NEW_CHECKS.atGoal : block.id === 'line' ? NEW_CHECKS.onLine
      : block.id === 'after' ? NEW_CHECKS.after : { type: 'near' as const, dir: block.id as 'front', dist: NEAR };
    return addRule(rules, check, block.id === 'line' ? NEW_ACTIONS.followLine : { type: 'stop' });
  }
  if (!rule) return null;
  if (block.group === 'decisions') {
    const type = block.id === 'closer' ? 'near' : 'far';
    const i = checksOf(rule.when).findIndex((c) => c.type === 'near' || c.type === 'far');
    if (i < 0) return null;
    return put({ ...rule, when: replaceCheck(rule.when, i, { ...(checksOf(rule.when)[i] as Extract<Check, { type: 'near' }>), type }) });
  }
  if (block.group === 'logic') {
    if (rule.when.type === 'otherwise') return null;
    const type = block.id === 'and' ? 'all' : 'any';
    // On a rule already joined, the block switches between "and" and "or".
    if ((rule.when.type === 'all' || rule.when.type === 'any') && rule.when.type !== type) return put({ ...rule, when: { type, of: rule.when.of } });
    return put({ ...rule, when: addCheck(rule.when, type) });
  }
  if (block.id === 'turnLeft' || block.id === 'turnRight') return put({ ...rule, do: addAction(rule.do, { type: 'turn', deg: block.id === 'turnLeft' ? 90 : -90 }) });
  if (block.id === 'move' || block.id === 'wait') return put({ ...rule, do: addAction(rule.do, NEW_STEPS[block.id]) });
  if (block.id === 'stop' && rule.do.type === 'steps') return put({ ...rule, do: addAction(rule.do, NEW_STEPS.stop) });
  return put({ ...rule, do: { ...NEW_ACTIONS[block.id] } });
}

// --- what happened in a run ---

export interface Moment { t: number; frame: number; rule: number; step: number | null }

/** Each time the robot took up another rule or step. */
export function moments(frames: Frame[]): Moment[] {
  const list: Moment[] = [];
  frames.forEach((f, frame) => {
    const last = list[list.length - 1];
    const step = f.step ?? null;
    if (f.rule >= 0 && (!last || last.rule !== f.rule || last.step !== step)) list.push({ t: f.t, frame, rule: f.rule, step });
  });
  return list;
}
export function momentText(rules: Rule[], m: Moment): string {
  const action = rules[m.rule]?.do;
  if (!action) return '';
  return action.type === 'steps' && m.step !== null ? stepText(action.steps[Math.min(m.step, action.steps.length - 1)]) : actionLines(action)[0];
}

/** Metres driven, and the straight line from start to goal. */
export function path(frames: Frame[], place: Place): { driven: number; straight: number } {
  const driven = frames.slice(1).reduce((sum, f, i) => sum + Math.hypot(f.x - frames[i].x, f.y - frames[i].y), 0);
  return { driven, straight: Math.max(0, Math.hypot(place.goal.x - place.start.x, place.goal.y - place.start.y) - place.goal.r) };
}

// --- changes worth trying ---

export interface Tweak { text: string; rules: Rule[] }

/** Small changes to try after a failed run. Only one that passes on a copy is ever suggested. */
export function tweaks(scene: Scene): Tweak[] {
  const list: Tweak[] = [];
  scene.rules.forEach((rule, i) => {
    checksOf(rule.when).forEach((c, k) => {
      if (c.type !== 'near') return;
      for (const by of [0.15, -0.1, 0.3]) {
        const dist = Math.round((c.dist + by) * 100) / 100;
        if (dist >= LIMITS.sensorDist.min && dist <= LIMITS.sensorDist.max) {
          list.push({ text: T.suggest.distance(i + 1, dist), rules: replaceRule(scene.rules, i, { ...rule, when: replaceCheck(rule.when, k, { ...c, dist }) }) });
        }
      }
    });
    const action = rule.do;
    if (action.type === 'forward' || action.type === 'goToGoal' || action.type === 'followLine') {
      for (const factor of [0.6, 1.4]) {
        const speed = Math.min(LIMITS.speed.max, Math.max(LIMITS.speed.min, Math.round(action.speed * factor * 100) / 100));
        list.push({ text: T.suggest.speed(i + 1, speed), rules: replaceRule(scene.rules, i, { ...rule, do: { ...action, speed } }) });
      }
    }
    if (action.type === 'forward') {
      list.push({ text: T.suggest.goal(i + 1), rules: replaceRule(scene.rules, i, { ...rule, do: { type: 'goToGoal', speed: action.speed } }) });
    }
  });
  return list;
}

export const missionOf = (place: Place): Mission | '' =>
  (Object.keys(missions) as Mission[]).find((k) => JSON.stringify(missions[k].place) === JSON.stringify(place)) ?? '';
