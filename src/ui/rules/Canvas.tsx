import { useRef } from 'react';
import { checksOf } from '../../engine/index';
import type { Rule } from '../../engine/types';
import { TEXT } from '../../i18n/en';
import type { CanvasKind, Tool } from './constants';
import { actionLines, whenText } from './helpers';

const T = TEXT.brain;

interface Props {
  kind: CanvasKind;
  rules: Rule[];
  tool: Tool;
  zoom: number;
  selected: number;
  /** The rule and step at the preview's current frame. */
  live: { rule: number; step: number | null } | null;
  /** Rules that have a warning. */
  warned: number[];
  onSelect: (i: number) => void;
  onDelete: (i: number) => void;
  onStart: () => void;
}

export function Canvas(props: Props) {
  const { rules, tool, selected, live } = props;
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const pick = (i: number) => {
    if (tool === 'delete') props.onDelete(i);
    else if (tool === 'select') props.onSelect(i);
  };
  const state = (i: number) => `${selected === i ? ' on' : ''}${live?.rule === i ? ' live' : ''}`;
  const uses = [...new Set(rules.flatMap((r) => checksOf(r.when)).map((c) => (c.type === 'near' || c.type === 'far' ? T.uses[c.dir] : T.uses[c.type])))];
  const act = (rule: Rule, i: number) => (
    <button type="button" className={`brain-node act${state(i)}`} aria-label={T.actNode(i + 1)} onClick={() => pick(i)}>
      <strong>{T.nodes.act}</strong>
      {actionLines(rule.do).map((line, k) => (
        <span key={k} className={live?.rule === i && live.step === k ? 'now' : ''}>{line}</span>
      ))}
    </button>
  );

  return (
    <div
      className={`brain-canvas ${tool}`}
      onPointerDown={(e) => {
        if (tool !== 'pan') return;
        const el = e.currentTarget;
        drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
        el.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        e.currentTarget.scrollLeft = drag.current.left - (e.clientX - drag.current.x);
        e.currentTarget.scrollTop = drag.current.top - (e.clientY - drag.current.y);
      }}
      onPointerUp={() => { drag.current = null; }}
      onPointerCancel={() => { drag.current = null; }}
    >
      <div className="brain-flow" style={{ zoom: props.zoom }}>
        {rules.length === 0 ? (
          <button type="button" className="primary" onClick={props.onStart}>{T.firstRule}</button>
        ) : props.kind === 'states' ? (
          <ol className="brain-states">
            {rules.map((rule, i) => (
              <li key={i}>
                <button type="button" className={`brain-node decide${state(i)}`} onClick={() => pick(i)}>
                  <strong>{T.state(i + 1)}</strong>
                  {actionLines(rule.do).map((line, k) => <span key={k}>{line}</span>)}
                </button>
                <ul>
                  {rules.map((other, j) => (j !== i || rule.do.type === 'steps') && (
                    <li key={j}>{rule.do.type === 'steps' ? T.afterSteps : ''}{whenText(other.when)} → {T.state(j + 1)}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        ) : (
          <>
            <div className="brain-node start">▶ {T.start}</div>
            <div className="brain-down" />
            <div className="brain-pair">
              <div className="brain-node observe"><strong>{T.nodes.observe}</strong><span>{uses.join(', ') || T.nothing}</span></div>
              <span className="brain-right">→</span>
              <div className="brain-node think"><strong>{T.nodes.think}</strong><span>{T.thinks}</span></div>
            </div>
            <div className="brain-down col" />
            {rules.map((rule, i) => (
              <div key={i} className="brain-rule">
                <div className="brain-pair">
                  {rule.when.type === 'otherwise' ? (
                    <button type="button" className={`brain-node decide${state(i)}`} onClick={() => pick(i)}>
                      <strong>{T.otherwise}</strong>
                    </button>
                  ) : (
                    <button type="button" className={`brain-node decide${state(i)}`} aria-label={T.decideNode(i + 1)} onClick={() => pick(i)}>
                      <strong>{T.nodes.decide} {i + 1}{props.warned.includes(i) ? ' ⚠' : ''}</strong>
                      <span>{whenText(rule.when)} ?</span>
                    </button>
                  )}
                  <span className="brain-right">{rule.when.type === 'otherwise' ? '→' : `${T.yes} →`}</span>
                  {act(rule, i)}
                </div>
                {i < rules.length - 1 && <div className="brain-down"><span>{T.no}</span></div>}
              </div>
            ))}
            <div className="brain-down col" />
            <div className="brain-node learn"><strong>{T.nodes.learn}</strong><span>{T.learns}</span></div>
            <p className="brain-again">↺ {T.again}</p>
          </>
        )}
      </div>
      {props.kind === 'canvas' && rules.length > 0 && (
        <ul className="brain-legend" aria-label={T.nodeTypes}>
          {(['observe', 'think', 'decide', 'act', 'learn'] as const).map((k) => <li key={k}><span className={k} />{T.nodes[k]}</li>)}
        </ul>
      )}
    </div>
  );
}
