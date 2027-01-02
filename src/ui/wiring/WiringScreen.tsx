import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { assemblyOf, checkWiring } from '../../engine/index';
import type { Slot } from '../../engine/index';
import { listPins } from '../../engine/circuit';
import { isWired } from '../../engine/types';
import type { Scene, Wire, WiredRobot } from '../../engine/types';
import { TEXT, formatCause } from '../../i18n/en';
import { catalogue } from '../../parts/catalogue';
import { extraGuide, wiringGuide } from '../../parts/workshop';
import { partModel } from '../../scene3d/build-models';
import { renderThumbnails } from '../../scene3d/place-models';
import { WiringWorkbench3D } from '../../scene3d/WiringWorkbench3D';
import type { WireBends, WorkbenchCameraPreset, WorkbenchView } from '../../scene3d/WiringWorkbench3D';
import { PARTS, PIN_FILTERS, PURPOSE_COLORS, TOOLS, WORKSHOP_STARTERS } from './constants';
import type { ColorMode, Mode, PartKey, PinFilter, PinKind, Tool } from './constants';
import { asWorkshop, checkRows, hasWire, partOf, pinKind, shortName, wireColor, wireKey } from './helpers';
import { ExitFullscreenIcon, FitIcon, FullscreenIcon, MinusIcon, PlusIcon, RedoIcon, UndoIcon } from '../icons';
import { Schematic } from './Schematic';
import '../build/build.css';
import './wiring.css';

type Exercise = (typeof WORKSHOP_STARTERS)[number];

interface Props {
  scene: Scene;
  exercise: string;
  banners: ReactNode;
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  redoCount: number;
  onUndo: () => void;
  onRedo: () => void;
  onChange: (next: Scene) => void;
  onExercise: (key: Exercise) => void;
  onContinue: () => void;
}

const T = TEXT.wiring;
const L = TEXT.labels;

export function WiringScreen(props: Props) {
  const wired = isWired(props.scene.robot);
  /** A ready-made robot is shown as a wired workshop robot. The scene takes it on the first change. */
  const shown = useMemo(() => (wired ? props.scene : asWorkshop(props.scene)), [wired, props.scene]);
  const exercise = wired ? WORKSHOP_STARTERS.find((k) => k === props.exercise) : undefined;
  /** Goes up on every pick, so picking the same exercise again starts it afresh. */
  const [attempt, setAttempt] = useState(0);
  const pick = (key: Exercise) => { setAttempt(attempt + 1); props.onExercise(key); };
  return (
    <div className="wiring-screen">
      <div className="wiring-head">
        <div>
          <h2>{T.title}</h2>
          <p className="muted">{T.subtitle}</p>
        </div>
        <label className="wiring-exercise">
          {T.exercise}
          <select value={exercise ?? ''} onChange={(e) => pick(e.target.value as Exercise)}>
            {!exercise && <option value="">{T.myRobot}</option>}
            {WORKSHOP_STARTERS.map((k) => <option key={k} value={k}>{TEXT.starters[k].name}</option>)}
          </select>
        </label>
        {exercise && <button type="button" onClick={() => pick(exercise)}>{T.restart}</button>}
        <button type="button" className="primary" onClick={props.onContinue}>{T.continue} →</button>
      </div>
      {props.banners}
      <p className="muted wiring-note">{exercise ? TEXT.starters[exercise].subtitle : wired ? '' : T.readyNote}</p>
      <Bench
        key={`${props.exercise}-${attempt}`}
        scene={shown}
        exercise={props.exercise}
        onChange={props.onChange}
        canUndo={props.canUndo}
        canRedo={props.canRedo}
        undoCount={props.undoCount}
        redoCount={props.redoCount}
        onUndo={props.onUndo}
        onRedo={props.onRedo}
      />
    </div>
  );
}

/** The parts, the wires and the checks. Remounted for each exercise, so nothing carries over. */
function Bench({
  scene, exercise, onChange, canUndo, canRedo, undoCount, redoCount, onUndo, onRedo,
}: Pick<Props, 'scene' | 'exercise' | 'onChange' | 'canUndo' | 'canRedo' | 'undoCount' | 'redoCount' | 'onUndo' | 'onRedo'>) {
  const robot = scene.robot as WiredRobot;
  const wires = robot.wires;
  const pins = useMemo(() => listPins(robot, catalogue.workshop), [robot]);
  const pinNames = useMemo(() => Object.keys(pins), [pins]);
  const status = checkWiring(scene, catalogue);
  const assembly = assemblyOf(robot);
  const partName = (id: string) => TEXT.parts.choices[id as keyof typeof TEXT.parts.choices] ?? id;

  const [mode, setMode] = useState<Mode>('3d');
  const [tool, setTool] = useState<Tool>('draw');
  const [picked, setPicked] = useState<PartKey>('chip');
  const [pin, setPin] = useState<string | null>(null);
  /** A wire being changed, named by its pins, so undo cannot leave it pointing at another wire. */
  const [editing, setEditing] = useState<{ wire: string; end: string | null } | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<PinFilter>('all');
  const [asTable, setAsTable] = useState(false);
  const [checked, setChecked] = useState(false);
  const [guided, setGuided] = useState(exercise !== 'findTheFault');
  const [showGuide, setShowGuide] = useState(false);
  const [view, setView] = useState<WorkbenchView>({ preset: 'perspective', zoom: 1, nonce: 0 });
  const [colorMode, setColorMode] = useState<ColorMode>('purpose');
  const [showWires, setShowWires] = useState(true);
  const [spinning, setSpinning] = useState(false);
  const [panning, setPanning] = useState(false);
  const [bends, setBends] = useState<WireBends>({});
  const [shifts, setShifts] = useState<Record<string, number>>({});
  const stage = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onFullscreen = () => setIsFullscreen(document.fullscreenElement === stage.current);
    document.addEventListener('fullscreenchange', onFullscreen);
    return () => document.removeEventListener('fullscreenchange', onFullscreen);
  }, []);

  /** Results stay hidden until the robot is switched on, or guided help is on. */
  const show = checked || guided;
  const fitted = PARTS.filter((p) => pinNames.some((name) => partOf(name) === p.key));
  const editIndex = editing ? wires.findIndex((w) => wireKey(w) === editing.wire) : -1;
  const guide = [...wiringGuide, ...extraGuide].filter(([a, b]) => a in pins && b in pins);
  const nextWire = guided ? guide.find(([a, b]) => !hasWire(wires, a, b)) ?? null : null;
  const faultPins = show
    ? status.faults.flatMap((f) => [f.params.pin, ...(Array.isArray(f.params.pins) ? f.params.pins : [])]).filter((p): p is string => typeof p === 'string')
    : [];
  const rows = checkRows(status.faults, fitted.map((p) => p.key));

  const motors = (catalogue.workshop.chassis[robot.chassis].motorsPerSide ?? 1) * 2;
  const amps = catalogue.workshop.board[robot.board].idleCurrent + motors * catalogue.workshop.motor[robot.motor].freeCurrent;
  const volts = catalogue.workshop.battery[robot.battery].voltage;

  const pictures = useMemo(() => {
    const list = fitted.map((p) => ({ key: p.key, slot: p.slot as Slot, id: String(assembly[p.slot as Slot] ?? '') }));
    const all = renderThumbnails(list.map((p) => () => partModel(p.slot, p.id, null)), 220, 160);
    return Object.fromEntries(list.map((p, i) => [p.key, all[i]]));
  }, [robot.sensors[0], robot.servo, robot.line]);
  const picture = (key: PartKey) => <span className="build-thumb">{pictures[key] ? <img src={pictures[key]} alt="" /> : null}</span>;
  const about = (key: PartKey) => {
    const slot = PARTS.find((p) => p.key === key)!.slot as Slot;
    return partName(String(assembly[slot] ?? ''));
  };
  /** Ticked when every pin the guide uses has a wire. It says nothing about the wire being right. */
  const isWiredUp = (key: PartKey) => {
    const used = guide.flat().filter((p) => partOf(p) === key);
    return used.length > 0 && used.every((p) => wires.some((w) => w.includes(p)));
  };
  const isFaulty = (key: PartKey) => faultPins.some((p) => partOf(p) === key);

  const change = (next: Partial<WiredRobot>) => {
    // Auto-wire on a complete robot changes nothing, so it must not turn a ready-made robot into this one.
    if (JSON.stringify({ ...robot, ...next }) === JSON.stringify(robot)) return;
    setChecked(false);
    const copy = structuredClone(scene);
    Object.assign(copy.robot, next);
    onChange(copy);
  };
  const setWires = (next: Wire[]) => change({ wires: next });
  const remove = (index: number) => {
    setEditing(null);
    setWires(wires.filter((_, i) => i !== index));
  };

  const tapPin = (name: string) => {
    setPicked(partOf(name) as PartKey);
    if (editing && editIndex >= 0) {
      const wire = wires[editIndex];
      if (!editing.end) {
        if (wire.includes(name)) setEditing({ ...editing, end: name });
        return;
      }
      const other = wire[0] === editing.end ? wire[1] : wire[0];
      setEditing(null);
      if (name === other || name === editing.end || hasWire(wires, other, name)) return;
      setWires(wires.map((w, i) => (i === editIndex ? (w[0] === editing.end ? [name, w[1]] : [w[0], name]) : w)));
      return;
    }
    if (tool !== 'draw') { setPin(pin === name ? null : name); return; }
    if (!pin || pin === name) { setPin(pin ? null : name); return; }
    setPin(null);
    if (!hasWire(wires, pin, name)) setWires([...wires, [pin, name]]);
  };

  const pickTool = (next: Tool) => {
    setTool(next);
    setPin(null);
    setEditing(null);
  };
  const startEdit = (index: number) => {
    setPin(null);
    setShowWires(true);
    setEditing({ wire: wireKey(wires[index]), end: null });
  };
  const addWire = () => { pickTool('draw'); setShowWires(true); };
  const arrange = () => {
    setBends({});
    setShifts({});
    setSpinning(false);
    setPanning(false);
    setView((v) => ({ preset: 'perspective', zoom: 1, nonce: v.nonce + 1 }));
  };
  const look = (next: Partial<WorkbenchView>) => {
    setSpinning(false);
    setView((v) => ({ ...v, ...next, nonce: v.nonce + 1 }));
  };
  const snapshot = () => {
    const canvas = stage.current?.querySelector('canvas');
    if (!canvas) return;
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = 'my-wiring.png';
    link.click();
  };

  const wanted = search.trim().toLowerCase();
  const listed = fitted.filter((p) => `${T.parts[p.key]} ${about(p.key)}`.toLowerCase().includes(wanted));
  const current = fitted.some((p) => p.key === picked) ? picked : 'chip';
  const ownPins = pinNames.filter((name) => partOf(name) === current && (filter === 'all' || pinKind(name) === filter));

  return (
    <div className="wiring-grid">
      <div className="wiring-left">
        <section className="card" aria-label={T.components}>
          <h3>{T.components}</h3>
          <input type="search" placeholder={T.search} aria-label={T.search} value={search} onChange={(e) => setSearch(e.target.value)} />
          <div className="wiring-parts">
            {listed.map((p) => (
              <button key={p.key} type="button" className={`wiring-part ${current === p.key ? 'on' : ''}`} onClick={() => setPicked(p.key)}>
                {picture(p.key)}
                <span className="wiring-part-text">
                  <strong>{T.parts[p.key]}</strong>
                  <small>{about(p.key)}</small>
                </span>
                {isFaulty(p.key)
                  ? <span className="wiring-mark bad">!</span>
                  : <span className={`wiring-mark ${isWiredUp(p.key) ? 'done' : ''}`}>{isWiredUp(p.key) ? '✓' : ''}</span>}
              </button>
            ))}
          </div>
        </section>
        <section className="card" aria-label={T.tools}>
          <h3>{T.tools}</h3>
          <div className="wiring-tools">
            <button type="button" className={tool === 'draw' ? 'primary' : ''} onClick={addWire}>＋ {T.toolNames.draw}</button>
            <button type="button" disabled={!guided} title={guided ? undefined : T.guideOff} onClick={() => setWires(structuredClone(guide))}>{L.wiringWireAll}</button>
            <button type="button" className="danger" onClick={() => { setEditing(null); setPin(null); setWires([]); }}>{L.wiringClearAll}</button>
            <button type="button" aria-pressed={colorMode === 'each'} className={colorMode === 'each' ? 'primary' : ''} onClick={() => setColorMode((c) => (c === 'each' ? 'purpose' : 'each'))}>{T.colorMap}</button>
          </div>
          <label htmlFor="battery-select">{L.wiringBatteryLabel}</label>
          <select id="battery-select" value={robot.battery} onChange={(e) => change({ battery: e.target.value })}>
            <option value="aaFresh">{L.wiringBatteryFresh}</option>
            <option value="aaWorn">{L.wiringBatteryWorn}</option>
          </select>
        </section>
        <section className="card" aria-label={T.guide}>
          <h3>{T.guide}</h3>
          <label>
            <input type="checkbox" checked={guided} onChange={(e) => setGuided(e.target.checked)} style={{ minHeight: 'auto' }} />{' '}
            {L.wiringGuidedToggle}
          </label>
          {!guided && <p className="muted">{T.guideOff}</p>}
          {nextWire && <strong>{L.wiringNextStep(nextWire[0], nextWire[1])}</strong>}
          {guided && (
            <button type="button" aria-expanded={showGuide} onClick={() => setShowGuide(!showGuide)}>{showGuide ? T.hideGuide : T.showGuide}</button>
          )}
          {guided && showGuide && (
            <ul className="wiring-guide">
              {guide.map((w) => (
                <li key={wireKey(w)} className={w === nextWire ? 'next' : ''}>
                  <span>{hasWire(wires, w[0], w[1]) ? '✓' : '○'}</span>
                  <span>{w[0]} → {w[1]}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <div className="wiring-mid">
        <div className="wiring-row">
          {(['3d', 'schematic'] as Mode[]).map((m) => (
            <button key={m} type="button" className={mode === m ? 'primary' : ''} onClick={() => setMode(m)}>{T.modes[m]}</button>
          ))}
        </div>
        <p className="muted" style={{ margin: 0 }}>{T.toolHints[tool]}</p>
        {editing && editIndex >= 0 && (
          <div className="banner warn wiring-row spread">
            <span>{editing.end ? T.editMove(editing.end) : T.editStart(wires[editIndex][0], wires[editIndex][1])}</span>
            <button type="button" onClick={() => setEditing(null)}>{T.cancel}</button>
          </div>
        )}
        {pin && tool === 'draw' && (
          <div className="banner warn wiring-row spread">
            <span>{L.wiringSelectedPin(pin)}</span>
            <button type="button" onClick={() => setPin(null)}>{L.pinClear}</button>
          </div>
        )}
        <div ref={stage} className={`wiring-stage ${mode === 'schematic' ? 'flat' : ''}`}>
          {mode === '3d' ? (
            <div className="wiring-canvas">
              <WiringWorkbench3D
                key={`${robot.sensors[0]}-${robot.servo}-${robot.line}`}
                robot={robot}
                pinNames={pinNames}
                selectedPin={editing?.end ?? pin}
                selectedPart={current}
                faults={status.faults}
                showFaults={show}
                view={view}
                tool={tool}
                colorMode={colorMode}
                showWires={showWires}
                spinning={spinning}
                panning={panning}
                bends={bends}
                onBend={(key, by) => setBends((b) => ({ ...b, [key]: by }))}
                onPinClick={tapPin}
                onPartClick={(key) => setPicked(key as PartKey)}
                onWireClick={(i) => { if (tool === 'delete') remove(i); }}
              />
            </div>
          ) : (
            <Schematic
              pinNames={pinNames}
              wires={wires}
              showWires={showWires}
              tool={tool}
              colorMode={colorMode}
              selectedPin={editing?.end ?? pin}
              faultPins={faultPins}
              shifts={shifts}
              onShift={(key, by) => setShifts((s) => ({ ...s, [key]: by }))}
              onPin={tapPin}
              onWire={(i) => { if (tool === 'delete') remove(i); }}
            />
          )}
          <div className="wiring-top">
            <div className="wiring-toolbar">
              {TOOLS.map((k) => (
                <button key={k} type="button" aria-pressed={tool === k} className={tool === k ? 'primary' : ''} onClick={() => pickTool(k)}>{T.toolNames[k]}</button>
              ))}
              <button type="button" onClick={arrange}>{T.arrange}</button>
            </div>
            <div className="wiring-top-right">
              <div className="wiring-toggles">
                <button type="button" aria-pressed={!showWires} className={showWires ? '' : 'primary'} onClick={() => setShowWires(!showWires)}>{T.hideWires}</button>
                {mode === '3d' && (
                  <>
                    <button type="button" aria-pressed={panning} className={panning ? 'primary' : ''} onClick={() => setPanning(!panning)}>{T.move}</button>
                    <button type="button" onClick={snapshot}>{T.savePicture}</button>
                  </>
                )}
              </div>
              <div className="wiring-stage-undo">
                <button
                  type="button"
                  className="icon-btn"
                  disabled={!canUndo}
                  onClick={onUndo}
                  aria-label={`${L.undoBtn} (${undoCount})`}
                  title={`${L.undoBtn} (${undoCount})`}
                >
                  <UndoIcon />
                </button>
                <button
                  type="button"
                  className="icon-btn"
                  disabled={!canRedo}
                  onClick={onRedo}
                  aria-label={`${L.redoBtn} (${redoCount})`}
                  title={`${L.redoBtn} (${redoCount})`}
                >
                  <RedoIcon />
                </button>
              </div>
            </div>
          </div>
          <div className="wiring-bottom">
            {mode === '3d' ? (
              <div className="wiring-views">
                {(Object.keys(T.views) as WorkbenchCameraPreset[]).map((p) => (
                  <button key={p} type="button" className={view.preset === p ? 'primary' : ''} onClick={() => look({ preset: p })}>{T.views[p]}</button>
                ))}
                <button type="button" aria-pressed={spinning} className={spinning ? 'primary' : ''} onClick={() => setSpinning(!spinning)}>{T.orbit}</button>
              </div>
            ) : <span />}
            <div className="wiring-zoom">
              {mode === '3d' && (
                <>
                  <button type="button" className="icon-btn" aria-label={TEXT.camera.zoomIn} title={TEXT.camera.zoomIn} onClick={() => look({ zoom: Math.min(2.2, view.zoom + 0.25) })}><PlusIcon /></button>
                  <button type="button" className="icon-btn" aria-label={TEXT.camera.zoomOut} title={TEXT.camera.zoomOut} onClick={() => look({ zoom: Math.max(0.6, view.zoom - 0.25) })}><MinusIcon /></button>
                  <button type="button" className="icon-btn" aria-label={T.fit} title={T.fit} onClick={() => look({ zoom: 1 })}><FitIcon /></button>
                </>
              )}
              <button
                type="button"
                className="icon-btn"
                aria-label={T.fullScreen}
                title={T.fullScreen}
                aria-pressed={isFullscreen}
                onClick={() => void (document.fullscreenElement ? document.exitFullscreen?.() : stage.current?.requestFullscreen?.())}
              >
                {isFullscreen ? <ExitFullscreenIcon /> : <FullscreenIcon />}
              </button>
            </div>
          </div>
        </div>

        <section className="card" aria-label={T.status}>
          <div className="wiring-legend">
            {colorMode === 'each'
              ? <span>{T.colorEach}</span>
              : (Object.keys(PURPOSE_COLORS) as PinKind[]).map((k) => (
                <span key={k}><span className="wiring-dot" style={{ background: PURPOSE_COLORS[k] }} />{T.legend[k]}</span>
              ))}
          </div>
          <div className="wiring-stats">
            <span>{T.voltage}<strong>{volts.toFixed(1)} V</strong></span>
            <span>{T.connections}<strong>{wires.length}</strong></span>
            <span>{T.componentCount}<strong>{fitted.length}</strong></span>
            <span>{T.status}<strong>{!show ? T.notChecked : status.faults.length === 0 ? T.valid : T.problems(status.faults.length)}</strong></span>
            <span>{T.current}<strong>~{amps.toFixed(2)} A</strong></span>
          </div>
        </section>
        <p className="muted" style={{ margin: 0, fontSize: '0.78rem' }}>{L.wiringSafetyNote}</p>
      </div>

      <div className="wiring-right">
        <section className="card" aria-label={T.selected}>
          <h3>{T.selected}</h3>
          <div className="wiring-picked">
            {picture(current)}
            <div>
              <strong>{T.parts[current]}</strong>
              <p>{about(current)}</p>
            </div>
          </div>
          <strong>{T.pins}</strong>
          <div className="wiring-row">
            {PIN_FILTERS.map((k) => (
              <button key={k} type="button" aria-pressed={filter === k} className={filter === k ? 'primary' : ''} onClick={() => setFilter(k)}>{T.filters[k]}</button>
            ))}
          </div>
          <div className="wiring-pins">
            {ownPins.map((name) => (
              <button
                key={name}
                type="button"
                title={T.pinJobs[name]}
                className={(editing?.end ?? pin) === name ? 'on' : wires.some((w) => w.includes(name)) ? 'used' : ''}
                onClick={() => tapPin(name)}
              >
                {shortName(name)}
              </button>
            ))}
          </div>
          {ownPins.length === 0 && <p className="muted">{T.noPins}</p>}
        </section>

        <section className="card" aria-label={T.connections}>
          <div className="wiring-row spread">
            <h3>{L.wiringConnections} ({wires.length})</h3>
            <button type="button" onClick={() => setAsTable(!asTable)}>{asTable ? T.asList : T.asTable}</button>
          </div>
          {wires.length === 0 && <p className="muted">{T.noWires}</p>}
          {asTable ? (
            <table className="wiring-table">
              <thead><tr><th>#</th><th>{T.from}</th><th>{T.to}</th></tr></thead>
              <tbody>{wires.map((w, i) => <tr key={`${wireKey(w)}-${i}`}><td>{i + 1}</td><td>{w[0]}</td><td>{w[1]}</td></tr>)}</tbody>
            </table>
          ) : (
            <ul className="wiring-wires">
              {wires.map((w, i) => (
                <li key={`${wireKey(w)}-${i}`}>
                  <span className="wiring-dot" style={{ background: wireColor(w, i, colorMode) }} />
                  <span>{w[0]} ↔ {w[1]}</span>
                  <button type="button" aria-label={T.editWire(w[0], w[1])} onClick={() => startEdit(i)}>✎</button>
                  <button type="button" className="danger" aria-label={T.removeWire(w[0], w[1])} onClick={() => remove(i)}>🗑</button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card" aria-label={T.checks}>
          <div className="wiring-row spread">
            <h3>{T.checks}</h3>
            {show && status.faults.length === 0 && <span className="status-badge ok">{T.allPassed}</span>}
          </div>
          <button type="button" className="primary" onClick={() => setChecked(true)}>{L.wiringSwitchOnBtn}</button>
          {!show ? <p className="muted">{T.hidden}</p> : (
            <>
              <div className={`banner ${status.ready ? 'ok' : 'fail'}`}>{status.ready ? L.wiringReady : L.wiringBlocked}</div>
              <ul className="wiring-checks">
                {rows.map(({ row, faults }) => (
                  <li key={row}>
                    <span className={`wiring-mark ${faults.length ? 'bad' : 'done'}`}>{faults.length ? '!' : '✓'}</span>
                    <div>
                      {T.rows[row]}{row === 'power' ? ` (${volts.toFixed(1)} V)` : ''}
                      {faults.map((f, i) => (
                        <div key={i} className={`banner ${f.stopsRun ? 'fail' : 'warn'}`}>{formatCause({ code: f.code, params: f.params, fix: 'wiring' })}</div>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
