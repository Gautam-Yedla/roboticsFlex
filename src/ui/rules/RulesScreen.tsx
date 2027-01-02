import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { checksOf, sceneFingerprint } from '../../engine/index';
import type { Fault, Issue, RobotInfo, Rule, RunOutput, Scene, Warning } from '../../engine/types';
import { TEXT, formatCause, formatWarning } from '../../i18n/en';
import { catalogue } from '../../parts/catalogue';
import { MISSIONS } from '../../parts/missions';
import type { Mission } from '../../parts/missions';
import { Viewport3D } from '../../scene3d/Viewport3D';
import { ProgramPanel } from '../ProgramPanel';
import { runSimulation } from '../sim-runner';
import { loadRuns, saveRun } from '../storage';
import { Canvas } from './Canvas';
import { BLOCKS, BLOCK_GROUPS, CANVASES, NEW_CHECKS, PLAY_SPEEDS, TOOLS, VIEWS, ZOOMS } from './constants';
import type { Block, BlockGroup, CanvasKind, Tool, View } from './constants';
import {
  actionLines, addRule, missionOf, momentText, moments, moveRule, path, removeRule, replaceRule, tweaks, applyBlock, whenText,
} from './helpers';
import type { Tweak } from './helpers';
import { NodeProperties } from './NodeProperties';
import './rules.css';

interface Props {
  scene: Scene;
  robotInfo: RobotInfo | null;
  warnings: Warning[];
  issues: Issue[];
  profileId: string;
  /** Goes up when sync changes what is saved. */
  savedVersion: number;
  banners: ReactNode;
  installResult: { ok: boolean; faults: Fault[] } | null;
  onChange: (next: Scene) => void;
  onMission: (key: Mission) => void;
  onInstall: () => void;
  onFix: (tab: 'build' | 'wiring') => void;
  onSave: () => void;
  onShare: () => Promise<string>;
  onContinue: () => void;
}

const T = TEXT.brain;
type Output = Extract<RunOutput, { ok: true }>;

export function RulesScreen(props: Props) {
  const { scene, robotInfo } = props;
  const rules = scene.rules;
  const [view, setView] = useState<View>('designer');
  const [kind, setKind] = useState<CanvasKind>('canvas');
  const [tool, setTool] = useState<Tool>('select');
  const [zoom, setZoom] = useState(1);
  const [selected, setSelected] = useState(0);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<BlockGroup | null>('actions');
  const [explain, setExplain] = useState(false);
  const [notice, setNotice] = useState('');
  const [run, setRun] = useState<{ scene: Scene; out: Output } | null>(null);
  const [busy, setBusy] = useState(false);
  const [frameAt, setFrameAt] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [playSpeed, setPlaySpeed] = useState(1);
  const [allLogs, setAllLogs] = useState(false);
  const [history, setHistory] = useState(0);
  const [suggestion, setSuggestion] = useState<{ scene: Scene; tweak: Tweak | null } | null>(null);
  const canvasHost = useRef<HTMLDivElement>(null);
  const latest = useRef(scene);
  latest.current = scene;

  // A result belongs to the scene it was run on. After an edit it is out of date.
  const shown = run?.scene === scene ? run.out : null;
  const frames = shown?.frames ?? [];
  const frame = frames[Math.min(frameAt, frames.length - 1)] ?? null;
  const events = useMemo(() => moments(frames), [shown]);
  const now = [...events].reverse().find((m) => m.frame <= frameAt) ?? null;
  const place = JSON.stringify(scene.place);
  const runs = useMemo(() => loadRuns(props.profileId, place), [props.profileId, props.savedVersion, place, history]);
  const mission = missionOf(scene.place);

  useEffect(() => {
    if (!playing || !shown) return;
    const started = performance.now();
    const from = shown.frames[Math.min(frameAt, shown.frames.length - 1)].t;
    let id = requestAnimationFrame(function tick(time) {
      const t = from + (Math.max(0, time - started) / 1000) * playSpeed;
      let i = shown.frames.findIndex((f) => f.t > t) - 1;
      if (i < 0) i = shown.frames.length - 1;
      setFrameAt(i);
      if (i >= shown.frames.length - 1) setPlaying(false);
      else id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [playing, playSpeed, shown]);

  const simulate = async (copy: Scene) => {
    const out = await runSimulation(copy, catalogue);
    return out.ok ? out : null;
  };

  const startRun = async () => {
    if (shown) {
      if (frameAt >= frames.length - 1) setFrameAt(0);
      setPlaying(true);
      return;
    }
    setBusy(true);
    setNotice('');
    try {
      const out = await simulate(scene);
      if (latest.current !== scene) return;
      if (!out) { setNotice(T.cannotRun); return; }
      setRun({ scene, out });
      setFrameAt(0);
      setPlaying(true);
      saveRun({ profileId: props.profileId, place, rules: JSON.stringify(rules), passed: out.result.passed });
      setHistory((n) => n + 1);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : T.cannotRun);
    } finally {
      setBusy(false);
    }
  };
  const stop = () => { setPlaying(false); setFrameAt(0); };

  /** Tries small changes on copies and offers the first that passes. */
  const findSuggestion = async () => {
    setBusy(true);
    try {
      for (const tweak of tweaks(scene)) {
        const out = await simulate({ ...structuredClone(scene), rules: tweak.rules });
        if (latest.current !== scene) return;
        if (out?.result.passed) { setSuggestion({ scene, tweak }); return; }
      }
      setSuggestion({ scene, tweak: null });
    } catch {
      setNotice(T.cannotRun);
    } finally {
      setBusy(false);
    }
  };

  const setRules = (next: Rule[]) => props.onChange({ ...scene, rules: next });
  const apply = (block: Block) => {
    const result = applyBlock(rules, current, block);
    if (!result) { setNotice(T.cannotUse); return; }
    setNotice('');
    setSelected(result[1]);
    setRules(result[0]);
  };
  const first = () => { const [next, at] = addRule(rules, NEW_CHECKS.near); setSelected(at); setRules(next); };
  const remove = (i: number) => { setRules(removeRule(rules, i)); setSelected(Math.max(0, i - 1)); };
  const current = Math.min(selected, Math.max(0, rules.length - 1));
  const pickMission = (key: string) => { if (key) { setSelected(0); props.onMission(key as Mission); } };

  const wanted = search.trim().toLowerCase();
  const groups = BLOCK_GROUPS.map((group) => ({
    group,
    blocks: BLOCKS[group].filter((b) => T.blocks[b.id as keyof typeof T.blocks].toLowerCase().includes(wanted)),
  })).filter((g) => g.blocks.length > 0);

  const warned = props.warnings.flatMap((w) => (typeof w.rule === 'number' ? [w.rule] : []));
  const has = (code: string) => props.warnings.some((w) => w.code === code);
  const validation: [boolean, string][] = [
    [rules.length > 0, T.valid.connected],
    [props.issues.length === 0, T.valid.conditions],
    [!has('NEEDS_SENSOR') && !has('NEEDS_LINE_SENSOR'), T.valid.sensors],
    [!has('NEVER_REACHED'), T.valid.conflicts],
    [!has('NEVER_MOVES'), T.valid.moves],
  ];
  const ready = validation.every(([ok]) => ok);

  const driven = shown ? path(frames, scene.place) : null;
  const firstReaction = shown ? events.find((m) => rules[m.rule]?.when.type !== 'otherwise') : undefined;
  const metrics: [string, string][] = [
    [T.metrics.success, runs.length ? `${Math.round((runs.filter((r) => r.passed).length / runs.length) * 100)}% (${runs.length})` : '–'],
    [T.metrics.reaction, firstReaction ? `${firstReaction.t.toFixed(1)} s` : '–'],
    [T.metrics.decisions, shown ? String(events.length) : '–'],
    [T.metrics.efficiency, shown?.result.passed && driven && driven.driven > 0 ? `${Math.min(100, Math.round((driven.straight / driven.driven) * 100))}%` : '–'],
  ];
  const outcome = shown ? (shown.result.passed ? T.passed : formatCause(shown.result.cause)) : '';
  const logs = events.map((m) => ({ t: m.t, text: momentText(rules, m), why: whenText(rules[m.rule].when) }));
  const currentRule = now ? rules[now.rule] : null;

  return (
    <div className="brain-screen">
      <div className="brain-head">
        <div className="brain-title">
          <h2>{T.title}</h2>
          <p className="muted">{T.subtitle}</p>
        </div>
        <label className="brain-mission">
          {T.mission}
          <select value={mission} onChange={(e) => pickMission(e.target.value)}>
            <option value="">{T.ownPlace}</option>
            {MISSIONS.map((k) => <option key={k} value={k}>{T.missions[k].name}</option>)}
          </select>
        </label>
        <button type="button" onClick={() => { props.onSave(); setNotice(T.saved); }}>{T.save}</button>
        <button type="button" className="primary" disabled={busy || rules.length === 0} onClick={startRun}>▶ {T.run}</button>
        <button type="button" onClick={props.onContinue}>{T.continue} →</button>
      </div>
      <div className="brain-row">
        {VIEWS.map((v) => <button key={v} type="button" className={view === v ? 'primary' : ''} onClick={() => setView(v)}>{T.views[v]}</button>)}
        <button type="button" aria-pressed={explain} className={explain ? 'primary' : ''} onClick={() => setExplain(!explain)}>{T.explain}</button>
        <button type="button" onClick={async () => setNotice(await props.onShare())}>{T.share}</button>
        <span role="status" className="muted">{notice}</span>
      </div>
      {props.banners}
      {explain && (
        <section className="card" aria-label={T.explain}>
          <ol className="brain-explain">
            {rules.map((r, i) => (
              <li key={i}>
                {r.when.type === 'otherwise' ? T.explainElse : T.explainIf(whenText(r.when))} {actionLines(r.do).join(', then ')}.
              </li>
            ))}
          </ol>
          <p className="muted">{T.explainNote}</p>
        </section>
      )}

      <div className="brain-grid">
        <div className="brain-left">
          <section className="card" aria-label={T.missionDesigner}>
            <h3>{T.missionDesigner}</h3>
            <strong>{mission ? T.missions[mission].name : T.ownPlace}</strong>
            <p className="muted">{mission ? T.missions[mission].goal : T.ownGoal}</p>
            <h3>{T.common}</h3>
            <div className="brain-list">
              {MISSIONS.map((k) => (
                <button key={k} type="button" className={mission === k ? 'on' : ''} onClick={() => pickMission(k)}>{T.missions[k].name}</button>
              ))}
            </div>
            <p className="muted">{T.missionNote}</p>
          </section>
          <section className="card" aria-label={T.blocksTitle}>
            <h3>{T.blocksTitle}</h3>
            <input type="search" placeholder={T.search} aria-label={T.search} value={search} onChange={(e) => setSearch(e.target.value)} />
            {groups.map(({ group, blocks }) => (
              <div key={group}>
                <button type="button" className="brain-group" aria-expanded={wanted !== '' || open === group} onClick={() => setOpen(open === group ? null : group)}>
                  <span>{T.groups[group]}</span><span>({BLOCKS[group].length})</span>
                </button>
                {(wanted !== '' || open === group) && (
                  <div className="brain-list">
                    <p className="muted">{T.groupHints[group]}</p>
                    {blocks.map((b) => <button key={b.id} type="button" onClick={() => apply(b)}>＋ {T.blocks[b.id as keyof typeof T.blocks]}</button>)}
                  </div>
                )}
              </div>
            ))}
          </section>
        </div>

        <div className="brain-mid">
          {view === 'python' ? (
            <ProgramPanel rules={rules} activeRule={now?.rule ?? null} installResult={props.installResult} onInstall={props.onInstall} onFix={props.onFix} />
          ) : view === 'flowchart' ? (
            <section className="card brain-chart" aria-label={T.views.flowchart}>
              <span className="pill">{T.start}</span>
              {rules.map((r, i) => (
                <div key={i}>
                  <span>↓</span>
                  {r.when.type !== 'otherwise' && <span className="diamond">{whenText(r.when)} ?</span>}
                  <span className="box">{r.when.type === 'otherwise' ? '' : `${T.yes} → `}{actionLines(r.do).join(' → ')}</span>
                  {i < rules.length - 1 && <span className="muted">{T.no}</span>}
                </div>
              ))}
              <span>↺ {T.again}</span>
            </section>
          ) : (
            <div ref={canvasHost} className="brain-stage">
              <div className="brain-row brain-stage-bar">
                {CANVASES.map((k) => <button key={k} type="button" className={kind === k ? 'primary' : ''} onClick={() => setKind(k)}>{T.canvases[k]}</button>)}
                <span className="brain-gap" />
                {TOOLS.map((k) => <button key={k} type="button" aria-pressed={tool === k} className={tool === k ? 'primary' : ''} onClick={() => setTool(k)}>{T.tools[k]}</button>)}
                <select aria-label={T.zoom} value={zoom} onChange={(e) => setZoom(Number(e.target.value))}>
                  {ZOOMS.map((z) => <option key={z} value={z}>{Math.round(z * 100)}%</option>)}
                </select>
                <button type="button" onClick={() => { if (document.fullscreenElement) document.exitFullscreen(); else canvasHost.current?.requestFullscreen?.(); }}>{T.fullScreen}</button>
              </div>
              <Canvas
                kind={kind}
                rules={rules}
                tool={tool}
                zoom={zoom}
                selected={current}
                live={now}
                warned={warned}
                onSelect={setSelected}
                onDelete={remove}
                onStart={first}
              />
              <p className="muted brain-hint">{T.hint}</p>
            </div>
          )}
        </div>

        <section className="card brain-side" aria-label={T.properties}>
          <h3>{T.properties}</h3>
          <NodeProperties
            rules={rules}
            selected={current}
            onChange={(rule) => setRules(replaceRule(rules, current, rule))}
            onMove={(by) => { setSelected(current + by); setRules(moveRule(rules, current, by)); }}
            onRemove={() => remove(current)}
          />
        </section>

        <div className="brain-right-col">
          <section className="card" aria-label={T.preview}>
            <h3>{T.preview}</h3>
            <div className="viewport-frame brain-preview">
              <Viewport3D scene={scene} robotInfo={robotInfo} frame={frame} ghostFrame={null} guesses={[]} cameraMode="top" zoom={1} interactivePredict={false} onFloorTap={() => {}} />
            </div>
            <div className="brain-row">
              <button type="button" className="primary" aria-label={T.play} disabled={busy || playing || rules.length === 0} onClick={startRun}>▶</button>
              <button type="button" aria-label={T.pause} disabled={!playing} onClick={() => setPlaying(false)}>⏸</button>
              <button type="button" aria-label={T.stopRun} disabled={!shown} onClick={stop}>⏹</button>
              <select aria-label={T.playSpeed} value={playSpeed} onChange={(e) => setPlaySpeed(Number(e.target.value))}>
                {PLAY_SPEEDS.map((s) => <option key={s} value={s}>{s}x</option>)}
              </select>
              <button type="button" disabled={!shown} onClick={() => { setPlaying(false); setFrameAt((i) => Math.min(frames.length - 1, i + 1)); }}>{T.stepOn}</button>
              <button type="button" onClick={() => { stop(); setRun(null); }}>{T.reset}</button>
            </div>
            {busy && <p className="muted">{T.working}</p>}
            {shown && frameAt >= frames.length - 1 && <div className={`banner ${shown.result.passed ? 'ok' : 'fail'}`}>{outcome}</div>}
          </section>
          <section className="card" aria-label={T.thinking}>
            <h3>{T.thinking}</h3>
            <dl className="brain-think">
              <dt>{T.observing}</dt>
              <dd>{frame?.sensors ? T.readings(frame.sensors.front, frame.sensors.left, frame.sensors.right) : '–'}</dd>
              <dt>{T.decision}</dt>
              <dd>{currentRule ? whenText(currentRule.when) : '–'}</dd>
              <dt>{T.action}</dt>
              <dd>{now ? momentText(rules, now) : '–'}</dd>
              <dt>{T.next}</dt>
              <dd>{!now ? '–' : currentRule?.do.type === 'steps' && now.step !== null && currentRule.do.steps[now.step + 1] ? actionLines(currentRule.do)[now.step + 1] : T.checkAgain}</dd>
            </dl>
          </section>
        </div>
      </div>

      <div className="brain-bottom">
        <section className="card" aria-label={T.timeline}>
          <h3>{T.timeline}</h3>
          {!shown ? <p className="muted">{T.noRun}</p> : (
            <ol className="brain-timeline">
              {events.map((m, i) => (
                <li key={i}>
                  <button type="button" className={now === m ? 'on' : ''} onClick={() => { setPlaying(false); setFrameAt(m.frame); }}>
                    <strong>{momentText(rules, m)}</strong><span>t = {m.t.toFixed(1)} s</span>
                  </button>
                </li>
              ))}
            </ol>
          )}
        </section>
        <section className="card" aria-label={T.logs}>
          <div className="brain-row spread">
            <h3>{T.logs}</h3>
            <button type="button" onClick={() => setAllLogs(!allLogs)}>{allLogs ? T.fewer : T.viewAll}</button>
          </div>
          <ul className="brain-logs">
            {!shown && <li>{T.noRun}</li>}
            {(allLogs ? logs : logs.slice(-6)).map((l, i) => <li key={i}>{l.t.toFixed(2)}  {l.why} → {l.text}</li>)}
            {shown && <li>{shown.result.durationS.toFixed(2)}  {outcome}</li>}
          </ul>
        </section>
        <section className="card" aria-label={T.validation}>
          <div className="brain-row spread">
            <h3>{T.validation}</h3>
            {ready && <span className="status-badge ok">{T.ready}</span>}
          </div>
          <ul className="brain-checks">
            {validation.map(([ok, label]) => <li key={label} className={ok ? 'ok' : 'bad'}>{ok ? '✓' : '!'} {label}</li>)}
          </ul>
          {props.warnings.map((w, i) => <div key={i} className="banner warn">{typeof w.rule === 'number' ? `${T.state(w.rule + 1)}: ` : ''}{formatWarning(w)}</div>)}
        </section>
        <section className="card" aria-label={T.metricsTitle}>
          <h3>{T.metricsTitle}</h3>
          <div className="brain-metrics">{metrics.map(([label, value]) => <span key={label}>{label}<strong>{value}</strong></span>)}</div>
          <p className="muted">{T.metricsNote}</p>
        </section>
        <WhatIf key={sceneFingerprint(scene)} scene={scene} simulate={simulate} />
        <section className="card" aria-label={T.nodes.learn}>
          <h3>{T.learnTitle}</h3>
          <p className="muted">{runs.length ? T.history(runs.length, runs.filter((r) => r.passed).length) : T.noHistory}</p>
          {shown && !shown.result.passed && (
            <>
              <p>{outcome}</p>
              <button type="button" disabled={busy} onClick={findSuggestion}>{T.findChange}</button>
            </>
          )}
          {suggestion?.scene === scene && (suggestion.tweak ? (
            <div className="banner ok">
              {suggestion.tweak.text} {T.testedPasses}{' '}
              <button type="button" onClick={() => setRules(suggestion.tweak!.rules)}>{T.applyChange}</button>
            </div>
          ) : <p className="muted">{T.noChange}</p>)}
        </section>
      </div>
    </div>
  );
}

const SURFACES = ['dry', 'wet', 'soapy', 'ice'];
const DISTANCES = [0.15, 0.2, 0.3, 0.45, 0.6, 1];
const SPEEDS = [0.2, 0.4, 0.6, 0.9, 1.2];

/** "What if" runs a changed copy of the scene. The user's own scene is never touched. */
function WhatIf({ scene, simulate }: { scene: Scene; simulate: (copy: Scene) => Promise<Output | null> }) {
  const [what, setWhat] = useState<'distance' | 'speed' | 'surface'>('distance');
  const [value, setValue] = useState('');
  const [result, setResult] = useState('');
  const values = what === 'distance' ? DISTANCES.map(String) : what === 'speed' ? SPEEDS.map(String) : SURFACES;
  const picked = values.includes(value) ? value : values[0];
  const hasDistance = scene.rules.some((r) => checksOf(r.when).some((c) => c.type === 'near' || c.type === 'far'));

  const test = async () => {
    setResult(T.working);
    const copy = structuredClone(scene);
    if (what === 'surface') copy.place.surface = picked;
    for (const rule of copy.rules) {
      if (what === 'distance') for (const c of checksOf(rule.when)) if (c.type === 'near' || c.type === 'far') c.dist = Number(picked);
      if (what === 'speed') {
        if (rule.do.type === 'steps') for (const s of rule.do.steps) { if (s.type === 'move') s.speed = Number(picked); }
        else if (rule.do.type !== 'stop') rule.do.speed = Number(picked);
      }
    }
    try {
      const out = await simulate(copy);
      setResult(!out ? T.cannotRun : out.result.passed ? T.passed : formatCause(out.result.cause));
    } catch {
      setResult(T.cannotRun);
    }
  };

  return (
    <section className="card" aria-label={T.whatIf}>
      <h3>{T.whatIf}</h3>
      <select aria-label={T.changeWhat} value={what} onChange={(e) => { setWhat(e.target.value as 'speed'); setValue(''); setResult(''); }}>
        <option value="distance">{T.whatNames.distance}</option>
        <option value="speed">{T.whatNames.speed}</option>
        <option value="surface">{T.whatNames.surface}</option>
      </select>
      <select aria-label={T.testValue} value={picked} onChange={(e) => { setValue(e.target.value); setResult(''); }}>
        {values.map((v) => <option key={v} value={v}>{what === 'surface' ? TEXT.surfaces[v as keyof typeof TEXT.surfaces] : what === 'speed' ? `${v} m/s` : `${v} m`}</option>)}
      </select>
      <button type="button" className="primary" disabled={scene.rules.length === 0 || (what === 'distance' && !hasDistance)} onClick={test}>{T.experiment} ▶</button>
      {what === 'distance' && !hasDistance && <p className="muted">{T.noDistance}</p>}
      {result && <div className="banner warn">{result}</div>}
    </section>
  );
}
