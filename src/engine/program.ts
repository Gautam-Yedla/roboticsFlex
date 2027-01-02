// Turns rule cards into the program a learner reads, and checks that it can be installed on the chip.
// The text is made by fixed rules, so the same cards always give the same code.
// It is for reading only: the run still comes from the cards.

import { readCircuit } from './circuit';
import { checksOf } from './rules';
import { isWired } from './types';
import type { Action, Catalogue, Check, Fault, Rule, Scene, Step, When } from './types';

/** `rule` is the card a line came from, so a screen can highlight it during a run (see `Frame.rule`). */
export interface ProgramLine { text: string; rule: number | null }

const NAMES = { near: 'distance', far: 'distance', atGoal: 'at_goal', onLine: 'on_line', after: 'time' };
const check = (c: Check) => {
  if (c.type === 'near' || c.type === 'far') return `distance("${c.dir}") ${c.type === 'near' ? '<' : '>'} ${c.dist}`;
  return c.type === 'after' ? `time() >= ${c.seconds}` : `${NAMES[c.type]}()`;
};
const condition = (when: When) => checksOf(when).map(check).join(when.type === 'any' ? ' or ' : ' and ');
const ACTIONS = { goToGoal: 'go_to_goal', forward: 'forward', followLine: 'follow_line' };
const step = (s: Step) => {
  if (s.type === 'turn') return s.deg < 0 ? `turn_right(${-s.deg})` : `turn_left(${s.deg})`;
  if (s.type === 'move') return `move(${s.metres}, ${s.speed})`;
  return s.type === 'wait' ? `wait(${s.seconds})` : 'stop()';
};
/** The lines an action is written as. */
const calls = (action: Action) => {
  if (action.type === 'steps') return action.steps.map(step);
  return [action.type === 'stop' ? 'stop()' : `${ACTIONS[action.type]}(${action.speed})`];
};

/** Python-style lines. Distances are in metres, speeds in metres per second. */
export function makeProgram(rules: Rule[]): ProgramLine[] {
  const names = new Set<string>();
  const body: ProgramLine[] = [];
  rules.forEach(({ when, do: action }, rule) => {
    const line = (text: string) => body.push({ text, rule });
    const commands = calls(action);
    for (const command of commands) names.add(command.slice(0, command.indexOf('(')));
    if (when.type === 'otherwise') {
      if (rule > 0) line('    else:');
      for (const command of commands) line(`${rule === 0 ? '    ' : '        '}${command}`);
      return;
    }
    for (const c of checksOf(when)) names.add(NAMES[c.type]);
    line(`    ${rule === 0 ? 'if' : 'elif'} ${condition(when)}:`);
    for (const command of commands) line(`        ${command}`);
  });

  const plain = (text: string): ProgramLine => ({ text, rule: null });
  if (body.length === 0) return [];
  return [plain(`from robot import ${[...names].sort().join(', ')}`), plain(''), plain('while True:'), ...body];
}

const isSensorFault = (f: Fault) => f.code === 'SENSOR_NOT_CONNECTED' || f.params.part === 'sensor';
const isLineFault = (f: Fault) => f.code === 'LINE_NOT_CONNECTED' || f.params.part === 'line';
const isServoFault = (f: Fault) => f.code === 'SERVO_NOT_CONNECTED' || f.params.part === 'servo';

/**
 * The "Install" step. It fails when the chip has no working power, or the cards use a sensor
 * that cannot answer. The scene must already be valid. It does not change how a run behaves.
 */
export function installProgram(scene: Scene, catalogue: Catalogue): { ok: boolean; faults: Fault[] } {
  const { robot, rules } = scene;
  const circuit = isWired(robot) ? readCircuit(robot, catalogue.workshop) : null;
  if (circuit && !circuit.ready) return { ok: false, faults: circuit.faults.filter((f) => f.stopsRun) };

  const checks = rules.flatMap(({ when }) => checksOf(when));
  const used = checks.flatMap((c) => (c.type === 'near' || c.type === 'far' ? [c.dir] : []));
  const usesLine = checks.some((c) => c.type === 'onLine') || rules.some((r) => r.do.type === 'followLine');
  if (usesLine && !(isWired(robot) && robot.line)) return { ok: false, faults: [{ code: 'NEEDS_LINE_SENSOR', params: {}, stopsRun: false }] };

  const sensors = isWired(robot) ? catalogue.workshop.sensors : catalogue.sensors;
  const fitted = robot.sensors.length > 0 ? sensors[robot.sensors[0]].directions : [];
  const directions = isWired(robot) && robot.servo && fitted.length > 0 ? ['front', 'left', 'right'] : fitted;
  const missing = used.find((dir) => !directions.includes(dir));
  if (missing) return { ok: false, faults: [{ code: 'NEEDS_SENSOR', params: { dir: missing }, stopsRun: false }] };

  const faults = circuit ? circuit.faults.filter((f) =>
    (used.length > 0 && !circuit.sensorWorks && isSensorFault(f))
    || (used.some((dir) => dir !== 'front') && isServoFault(f))
    || (usesLine && isLineFault(f))) : [];
  return { ok: faults.length === 0, faults };
}
