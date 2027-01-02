import { LIMITS, checksOf } from '../../engine/index';
import type { Action, Check, Rule, Step } from '../../engine/types';
import { TEXT } from '../../i18n/en';
import { NumberField } from '../place/NumberField';
import { CHECK_TYPES, DIRS, DRIVE_TYPES, NEW_ACTIONS, NEW_CHECKS, NEW_STEPS, STEP_TYPES } from './constants';
import { addCheck, removeCheck, replaceCheck, whenText } from './helpers';

const T = TEXT.brain;

interface Props {
  rules: Rule[];
  selected: number;
  onChange: (rule: Rule) => void;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}

export function NodeProperties({ rules, selected, onChange, onMove, onRemove }: Props) {
  const rule = rules[selected];
  if (!rule) return <p className="muted">{T.pickNode}</p>;
  const { when, do: action } = rule;
  const isElse = when.type === 'otherwise';

  const checkFields = (check: Check, i: number) => {
    const set = (next: Check) => onChange({ ...rule, when: replaceCheck(when, i, next) });
    return (
      <div key={i} className="brain-fields">
        <select aria-label={T.condition} value={check.type} onChange={(e) => set({ ...NEW_CHECKS[e.target.value as Check['type']] })}>
          {CHECK_TYPES.map((k) => <option key={k} value={k}>{T.checkNames[k]}</option>)}
        </select>
        {(check.type === 'near' || check.type === 'far') && (
          <>
            <select aria-label={T.direction} value={check.dir} onChange={(e) => set({ ...check, dir: e.target.value as 'front' })}>
              {DIRS.map((d) => <option key={d} value={d}>{T.dirs[d]}</option>)}
            </select>
            <NumberField label={T.metres} value={check.dist} step={0.05} min={LIMITS.sensorDist.min} max={LIMITS.sensorDist.max} onCommit={(dist) => set({ ...check, dist })} />
          </>
        )}
        {check.type === 'after' && (
          <NumberField label={T.seconds} value={check.seconds} step={1} min={LIMITS.afterS.min} max={LIMITS.afterS.max} onCommit={(seconds) => set({ ...check, seconds })} />
        )}
        {checksOf(when).length > 1 && <button type="button" onClick={() => onChange({ ...rule, when: removeCheck(when, i) })}>{T.remove}</button>}
      </div>
    );
  };

  const setAction = (next: Action) => onChange({ ...rule, do: next });
  const setSteps = (steps: Step[]) => setAction({ type: 'steps', steps });
  const stepFields = (steps: Step[]) => steps.map((step, i) => {
    const set = (next: Step) => setSteps(steps.map((s, k) => (k === i ? next : s)));
    const swap = (j: number) => setSteps(steps.map((s, k) => (k === i ? steps[j] : k === j ? steps[i] : s)));
    return (
      <div key={i} className="brain-fields brain-step">
        <select aria-label={T.stepN(i + 1)} value={step.type} onChange={(e) => set({ ...NEW_STEPS[e.target.value as Step['type']] })}>
          {STEP_TYPES.map((k) => <option key={k} value={k}>{T.stepNames[k]}</option>)}
        </select>
        {step.type === 'turn' && (
          <>
            <select aria-label={T.direction} value={step.deg < 0 ? 'right' : 'left'} onChange={(e) => set({ type: 'turn', deg: Math.abs(step.deg) * (e.target.value === 'right' ? -1 : 1) })}>
              <option value="left">{T.dirs.left}</option>
              <option value="right">{T.dirs.right}</option>
            </select>
            <NumberField label={T.degrees} value={Math.abs(step.deg)} step={15} min={LIMITS.turnDeg.min} max={LIMITS.turnDeg.max} onCommit={(deg) => set({ type: 'turn', deg: step.deg < 0 ? -deg : deg })} />
          </>
        )}
        {step.type === 'move' && (
          <>
            <NumberField label={T.metres} value={step.metres} step={0.1} min={LIMITS.moveM.min} max={LIMITS.moveM.max} onCommit={(metres) => set({ ...step, metres })} />
            <NumberField label={T.speed} value={step.speed} step={0.1} min={LIMITS.speed.min} max={LIMITS.speed.max} onCommit={(speed) => set({ ...step, speed })} />
          </>
        )}
        {step.type === 'wait' && (
          <NumberField label={T.seconds} value={step.seconds} step={0.5} min={LIMITS.waitS.min} max={LIMITS.waitS.max} onCommit={(seconds) => set({ type: 'wait', seconds })} />
        )}
        <span className="brain-row">
          <button type="button" aria-label={T.stepUp(i + 1)} disabled={i === 0} onClick={() => swap(i - 1)}>↑</button>
          <button type="button" aria-label={T.stepDown(i + 1)} disabled={i === steps.length - 1} onClick={() => swap(i + 1)}>↓</button>
          <button type="button" aria-label={T.stepRemove(i + 1)} disabled={steps.length === 1} onClick={() => setSteps(steps.filter((_, k) => k !== i))}>🗑</button>
        </span>
      </div>
    );
  });

  return (
    <div className="brain-props">
      <span className="brain-tag">{isElse ? T.otherwise : `${T.nodes.decide} ${selected + 1}`}</span>
      <strong>{isElse ? T.elseName : whenText(when)}</strong>

      {!isElse && (
        <>
          <h4>{T.condition}</h4>
          {checksOf(when).map(checkFields)}
          <div className="brain-row">
            {checksOf(when).length < LIMITS.checks.max && when.type !== 'any' && <button type="button" onClick={() => onChange({ ...rule, when: addCheck(when, 'all') })}>{T.addAnd}</button>}
            {checksOf(when).length < LIMITS.checks.max && when.type !== 'all' && <button type="button" onClick={() => onChange({ ...rule, when: addCheck(when, 'any') })}>{T.addOr}</button>}
          </div>
        </>
      )}

      <h4>{isElse ? T.then : T.ifYes}</h4>
      <select
        aria-label={T.actionKind}
        value={action.type}
        onChange={(e) => setAction(e.target.value === 'steps'
          ? { type: 'steps', steps: [{ type: 'stop' }, { type: 'turn', deg: -90 }] }
          : { ...NEW_ACTIONS[e.target.value as keyof typeof NEW_ACTIONS] })}
      >
        {[...DRIVE_TYPES, 'steps' as const].map((k) => <option key={k} value={k}>{T.actionNames[k]}</option>)}
      </select>
      {action.type === 'steps' ? (
        <>
          {stepFields(action.steps)}
          {action.steps.length < LIMITS.steps.max && <button type="button" onClick={() => setSteps([...action.steps, { ...NEW_STEPS.move }])}>{T.addStep}</button>}
          <p className="muted">{T.stepsNote}</p>
        </>
      ) : action.type !== 'stop' && (
        <NumberField label={T.speed} value={action.speed} step={0.1} min={LIMITS.speed.min} max={LIMITS.speed.max} onCommit={(speed) => setAction({ ...action, speed })} />
      )}

      {!isElse && (
        <>
          <h4>{T.connections}</h4>
          <p className="muted">{T.yes} → {T.nodes.act}</p>
          <p className="muted">{T.no} → {rules[selected + 1] ? whenText(rules[selected + 1].when) : T.nothing}</p>
          <div className="brain-row">
            <button type="button" disabled={selected === 0} onClick={() => onMove(-1)}>{T.earlier}</button>
            <button type="button" disabled={selected >= rules.length - 2} onClick={() => onMove(1)}>{T.later}</button>
            <button type="button" className="danger" onClick={onRemove}>{T.removeRule}</button>
          </div>
        </>
      )}
    </div>
  );
}
