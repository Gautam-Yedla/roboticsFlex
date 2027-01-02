import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { LIMITS } from '../../engine/index';
import type { Place, RobotInfo, Scene } from '../../engine/types';
import { TEXT } from '../../i18n/en';
import { PlaceViewport } from '../../scene3d/PlaceViewport';
import type { PlaceView, ViewRequest } from '../../scene3d/PlaceViewport';
import { buildRoom, makeObstacle, makeTerrain, renderThumbnails } from '../../scene3d/place-models';
import type { SavedCreation } from '../storage';
import { blankPlace, starters } from '../../parts/places';
import { ExitFullscreenIcon, FitIcon, FullscreenIcon, MinusIcon, PlusIcon, RedoIcon, UndoIcon } from '../icons';
import { NumberField } from './NumberField';
import { DEFAULT_ROBOT_SIZE, ENVIRONMENTS, ENVIRONMENT_PACKS, FACINGS, SNAP_STEPS } from './constants';
import type { Environment } from './constants';
import {
  MIN_TAPE, OBJECT_TYPES, TURN_STEP_DEG, ZONE_KINDS, add, addTape, addTerrain, canAdd, canAddTape, canAddTerrain, degreesOf, duplicate, exists, isArea, move,
  positionOf, remove, resize, resizeRoom, rotate, shapeTerrain, steepnessOf,
} from './edit';
import type { Selection } from './edit';
import './place.css';

interface Props {
  scene: Scene;
  robotInfo: RobotInfo | null;
  banners: ReactNode;
  saved: SavedCreation[];
  onChange: (next: Scene) => void;
  onPickEnvironment: (key: Environment) => void;
  onContinue: () => void;
  /** Returns what is wrong with the text, or null if it was opened. */
  onLoadText: (text: string) => string | null;
  onOpenSaved: (scene: Scene) => void;
  onRenameSaved: (id: string, title: string) => void;
  onDeleteSaved: (id: string) => void;
  onCopyLink: () => Promise<string>;
  /** The robot on the Build step is missing a part, so it cannot be saved or shared. */
  unfinished: boolean;
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  redoCount: number;
  onUndo: () => void;
  onRedo: () => void;
}

const T = TEXT.place;
const nameOf = (kind: string) =>
  kind === 'tape' ? TEXT.place.tape : kind === 'ramp' ? TEXT.place.ramp : kind === 'platform' ? TEXT.place.platform : TEXT.boxes[kind as keyof typeof TEXT.boxes] ?? TEXT.surfaces[kind as keyof typeof TEXT.surfaces] ?? TEXT.boxes.unknown;
const Later = () => <span className="later-badge">{TEXT.labels.laterBadge}</span>;

export function PlaceScreen(props: Props) {
  const { scene, robotInfo, onChange } = props;
  const { place, pass } = scene;
  const [picked, setSelection] = useState<Selection>({ type: 'start' });
  const selection = exists(place, picked) ? picked : null;
  const [tool, setTool] = useState<'move' | 'resize' | 'rotate'>('move');
  const [tab, setTab] = useState<keyof typeof T.tabs>('objects');
  const [showGrid, setShowGrid] = useState(true);
  const [snapOn, setSnapOn] = useState(true);
  const [snapStep, setSnapStep] = useState(0.25);
  const [request, setRequest] = useState<ViewRequest>({ view: 'persp', zoom: 1, nonce: 0 });
  const [panel, setPanel] = useState<'load' | 'share' | null>(null);
  const [text, setText] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onFullscreen = () => setIsFullscreen(document.fullscreenElement === stageRef.current);
    document.addEventListener('fullscreenchange', onFullscreen);
    return () => document.removeEventListener('fullscreenchange', onFullscreen);
  }, []);

  const step = snapOn ? snapStep : 0;
  const robot = {
    length: robotInfo?.blocks.find((b) => b.part === 'chassis')?.length ?? DEFAULT_ROBOT_SIZE.length,
    width: robotInfo?.width ?? DEFAULT_ROBOT_SIZE.width,
    sensor: scene.robot.sensors.length > 0,
  };
  const environment = ENVIRONMENTS.find((key) => ENVIRONMENT_PACKS[key] === place.pack);

  const thumbs = useMemo(() => {
    const car = { ...DEFAULT_ROBOT_SIZE, sensor: true };
    const rooms = ENVIRONMENTS.map((key) => () => buildRoom(key === 'emptyRoom' ? blankPlace : starters[key].place, car, true, 0.5));
    const items = OBJECT_TYPES.map((o) => () => makeObstacle(o.kind, o.w, o.h));
    const raised = (['ramp', 'platform'] as const).map((kind) => () => makeTerrain({ x: 0, y: 0, w: 1.5, h: 1, kind, rise: 0.3, dir: 0 }));
    const all = renderThumbnails([...rooms, ...items, ...raised], 220, 140);
    return { rooms: all.slice(0, rooms.length), items: all.slice(rooms.length, -raised.length), raised: all.slice(-raised.length) };
  }, []);

  const setPlace = (next: Place) => onChange({ ...scene, place: next });
  const setPass = (key: 'timeLimit' | 'minGap', value: number) => onChange({ ...scene, pass: { ...pass, [key]: value } });
  const apply = (result: { place: Place; sel: Selection }) => {
    if (result.place === place) return;
    setSelection(result.sel);
    setPlace(result.place);
  };
  const removable = isArea(selection);
  const deleteSelected = () => {
    if (!removable) return;
    setSelection(null);
    setPlace(remove(place, selection));
  };
  const nudge = (dx: number, dy: number) => {
    const at = positionOf(place, selection);
    if (at) setPlace(move(place, selection, at.x + dx * (step || 0.1), at.y + dy * (step || 0.1)));
  };

  const deleteRef = useRef(deleteSelected);
  deleteRef.current = deleteSelected;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if ((e.key === 'Delete' || e.key === 'Backspace') && !['INPUT', 'TEXTAREA', 'SELECT'].includes(tag ?? '')) deleteRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const view = (next: Partial<ViewRequest>) => setRequest((r) => ({ ...r, ...next, nonce: r.nonce + 1 }));
  const piece = selection?.type === 'terrain' ? place.terrain?.[selection.index] : undefined;
  const tape = selection?.type === 'tape' ? place.tape?.[selection.index] : undefined;
  const area = selection?.type === 'box' ? place.boxes[selection.index] : selection?.type === 'patch' ? place.surfaces[selection.index]
    : tape ?? piece ?? null;
  const position = positionOf(place, selection);
  const turnable = selection?.type === 'box' ? place.boxes[selection.index] : tape ?? null;
  const selectedName = area ? (tape ? T.tape : nameOf((area as unknown as { kind: string }).kind)) : selection?.type === 'goal' ? T.goal : selection?.type === 'start' ? T.start : null;
  const facing = FACINGS.find((f) => Math.abs(f.dir - place.start.dir) < 0.001)?.key ?? 'other';

  const card = (key: string, label: string, picture: string | undefined, onClick: () => void, options: { on?: boolean; later?: boolean; off?: boolean } = {}) => (
    <button key={key} type="button" className={`place-card ${options.on ? 'on' : ''}`} disabled={options.later || options.off} onClick={onClick}>
      <span className="place-thumb">{picture ? <img src={picture} alt="" /> : null}</span>
      <span>{label}</span>
      {options.later && <Later />}
    </button>
  );

  return (
    <div className="place-screen">
      <div className="place-head">
        <div>
          <h2>{T.title}</h2>
          <p className="muted">{T.subtitle}</p>
        </div>
        <span className="place-name">{environment ? T.environments[environment] : T.custom}</span>
        <button type="button" disabled={!environment} onClick={() => environment && props.onPickEnvironment(environment)}>{T.reset}</button>
        <button type="button" aria-expanded={panel === 'load'} onClick={() => { setPanel(panel === 'load' ? null : 'load'); setMessage(null); }}>{T.load}</button>
        <button type="button" aria-expanded={panel === 'share'} disabled={props.unfinished} title={props.unfinished ? T.unfinished : undefined} onClick={() => { setPanel(panel === 'share' ? null : 'share'); setMessage(null); }}>{T.share}</button>
        <button type="button" disabled>{T.template} <Later /></button>
        <button type="button" className="primary" onClick={props.onContinue}>{T.continue} →</button>
      </div>

      {panel === 'share' && !props.unfinished && (
        <section className="card place-panel">
          <div className="row">
            <button type="button" onClick={async () => setMessage(await props.onCopyLink())}>{T.copyLink}</button>
            <button
              type="button"
              onClick={async () => {
                const json = JSON.stringify(scene);
                setText(json);
                try {
                  await navigator.clipboard.writeText(json);
                  setMessage(T.copied);
                } catch {
                  setMessage(TEXT.labels.shareCopyFailed);
                  setPanel('load');
                }
              }}
            >
              {T.copyJson}
            </button>
          </div>
          {message && <p className="muted">{message}</p>}
        </section>
      )}
      {panel === 'load' && (
        <section className="card place-panel">
          <strong>{T.loadTitle}</strong>
          {props.saved.length === 0 && <span className="muted">{T.noSaved}</span>}
          <ul className="place-saved">
            {props.saved.map((c) => (
              <li key={c.id}>
                <button type="button" className="place-saved-open" onClick={() => { props.onOpenSaved(c.scene); setPanel(null); }}>{c.title}</button>
                <button
                  type="button"
                  aria-label={T.renameSaved(c.title)}
                  onClick={() => {
                    const title = window.prompt(T.newName, c.title);
                    if (title) props.onRenameSaved(c.id, title);
                  }}
                >
                  {T.rename}
                </button>
                <button
                  type="button"
                  className="danger"
                  aria-label={T.deleteSaved(c.title)}
                  onClick={() => window.confirm(T.confirmDeleteSaved(c.title)) && props.onDeleteSaved(c.id)}
                >
                  {T.tools.delete}
                </button>
              </li>
            ))}
          </ul>
          <label className="place-field">
            <span>{T.paste}</span>
            <textarea rows={3} className="mono" value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          <div className="row">
            <button type="button" onClick={() => { const problem = props.onLoadText(text); setMessage(problem); if (!problem) setPanel(null); }}>{T.open}</button>
          </div>
          {message && <div className="banner fail">{message}</div>}
        </section>
      )}
      {props.banners}

      <div className="place-grid">
        <div className="place-left">
          <section className="card">
            <h2>{T.environment}</h2>
            <div className="place-cards two">
              {ENVIRONMENTS.map((key, i) => card(key, T.environments[key], thumbs.rooms[i], () => props.onPickEnvironment(key), { on: environment === key }))}
            </div>
          </section>
          <section className="card">
            <h2>{T.templates}</h2>
            <div className="place-cards three">
              {T.templateNames.map((name) => <button key={name} type="button" className="place-card" disabled>{name}<Later /></button>)}
            </div>
          </section>
          <section className="card">
            <h2>{T.addToScene}</h2>
            <div className="place-tabs">
              {(Object.keys(T.tabs) as (keyof typeof T.tabs)[]).map((key) => (
                <button key={key} type="button" className={tab === key ? 'primary' : ''} onClick={() => setTab(key)}>{T.tabs[key]}</button>
              ))}
            </div>
            <div className="place-cards three">
              {OBJECT_TYPES.map((o, i) => o.tab === tab && card(o.kind, nameOf(o.kind), thumbs.items[i], () => apply(add(place, 'box', o.kind, o.w, o.h)), { off: !canAdd(place, 'box') }))}
              {tab === 'obstacles' && (['ramp', 'platform'] as const).map((kind, i) => card(kind, nameOf(kind), thumbs.raised[i], () => apply(addTerrain(place, kind)), { off: !canAddTerrain(place) }))}
              {tab === 'obstacles' && place.slope && <p className="muted">{T.slopeOrRamp}</p>}
              {tab === 'zones' && card('tape', T.tape, undefined, () => apply(addTape(place)), { off: !canAddTape(place) })}
              {tab === 'zones' && ZONE_KINDS.map((kind) => card(kind, nameOf(kind), undefined, () => apply(add(place, 'patch', kind, 1, 1)), { off: !canAdd(place, 'patch') }))}
              {tab === 'markers' && card('start', T.start, undefined, () => setSelection({ type: 'start' }), { on: selection?.type === 'start' })}
              {tab === 'markers' && card('goal', T.goal, undefined, () => setSelection({ type: 'goal' }), { on: selection?.type === 'goal' })}
            </div>
          </section>
        </div>

        <div className="place-mid">
          <div className="place-stage" ref={stageRef}>
            <PlaceViewport
              place={place} robot={robot} selection={selection} tool={tool} showGrid={showGrid} step={step}
              request={request} onSelect={setSelection} onCommit={setPlace}
            />
            <div className="place-top">
              <div className="place-tools">
                <button type="button" className={tool === 'move' ? 'primary' : ''} onClick={() => setTool('move')}>{T.tools.move}</button>
                <button type="button" className={tool === 'resize' ? 'primary' : ''} onClick={() => setTool('resize')}>{T.tools.resize}</button>
                <button type="button" disabled={!removable} onClick={() => apply(duplicate(place, selection))}>{T.tools.duplicate}</button>
                <button type="button" disabled={!removable} className="danger" onClick={deleteSelected}>{T.tools.delete}</button>
                <button type="button" className={tool === 'rotate' ? 'primary' : ''} onClick={() => setTool('rotate')}>{T.tools.rotate}</button>
              </div>
              <div className="place-top-right">
                <div className="place-toggles">
                  <button type="button" className={showGrid ? 'primary' : ''} aria-pressed={showGrid} onClick={() => setShowGrid((v) => !v)}>{T.grid}</button>
                  <button type="button" className={snapOn ? 'primary' : ''} aria-pressed={snapOn} onClick={() => setSnapOn((v) => !v)}>{T.snap}</button>
                  <select aria-label={T.snapStep} value={snapStep} onChange={(e) => setSnapStep(Number(e.target.value))}>
                    {SNAP_STEPS.map((s) => <option key={s} value={s}>{s} m</option>)}
                  </select>
                </div>
                <div className="place-undo">
                  <button
                    type="button"
                    className="icon-btn"
                    disabled={!props.canUndo}
                    onClick={props.onUndo}
                    aria-label={`${TEXT.labels.undoBtn} (${props.undoCount})`}
                    title={`${TEXT.labels.undoBtn} (${props.undoCount})`}
                  >
                    <UndoIcon />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    disabled={!props.canRedo}
                    onClick={props.onRedo}
                    aria-label={`${TEXT.labels.redoBtn} (${props.redoCount})`}
                    title={`${TEXT.labels.redoBtn} (${props.redoCount})`}
                  >
                    <RedoIcon />
                  </button>
                </div>
              </div>
            </div>
            <div className="place-bottom">
              <div className="place-views">
                {(Object.keys(T.views) as PlaceView[]).map((key) => (
                  <button key={key} type="button" className={request.view === key ? 'primary' : ''} onClick={() => view({ view: key, zoom: 1 })}>{T.views[key]}</button>
                ))}
              </div>
              <div className="place-zoom">
                <button type="button" className="icon-btn" aria-label={T.zoomIn} title={T.zoomIn} onClick={() => view({ zoom: Math.min(3, request.zoom * 1.25) })}><PlusIcon /></button>
                <button type="button" className="icon-btn" aria-label={T.zoomOut} title={T.zoomOut} onClick={() => view({ zoom: Math.max(0.5, request.zoom / 1.25) })}><MinusIcon /></button>
                <button type="button" className="icon-btn" aria-label={T.fit} title={T.fit} onClick={() => view({ zoom: 1 })}><FitIcon /></button>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={T.full}
                  title={T.full}
                  aria-pressed={isFullscreen}
                  onClick={() => void (document.fullscreenElement ? document.exitFullscreen?.() : stageRef.current?.requestFullscreen?.())}
                >
                  {isFullscreen ? <ExitFullscreenIcon /> : <FullscreenIcon />}
                </button>
              </div>
            </div>
          </div>
          <section className="card">
            <div className="place-tabs">
              <button type="button" className="primary">{T.conditions}</button>
              <button type="button" disabled>{T.triggers} <Later /></button>
            </div>
            <div className="place-conditions">
              <button type="button" onClick={() => setSelection({ type: 'start' })}><strong>{T.start}</strong><span>{place.start.speed ? `${place.start.speed} m/s` : 'At t = 0 s'}</span></button>
              <button type="button" onClick={() => setSelection({ type: 'goal' })}><strong>{T.target}</strong><span>{T.targetNote}</span></button>
              <NumberField label={T.timeLimit} value={pass.timeLimit} step={5} min={LIMITS.timeLimit.min} max={LIMITS.timeLimit.max} onCommit={(v) => setPass('timeLimit', v)} />
              <NumberField label={T.minGap} value={pass.minGap} step={0.05} min={LIMITS.minGap.min} max={LIMITS.minGap.max} onCommit={(v) => setPass('minGap', v)} />
              <button type="button" disabled>+ {T.addCondition} <Later /></button>
            </div>
          </section>
        </div>

        <div className="place-right">
          <section className="card">
            <h2>{T.selected}{selectedName ? `: ${selectedName}` : ''}</h2>
            {!position && <p className="muted">{T.nothing}</p>}
            {position && (
              <>
                <div className="place-pair">
                  <NumberField label={`${T.x} (m)`} value={position.x} step={step || 0.1} onCommit={(v) => setPlace(move(place, selection, v, position.y))} />
                  <NumberField label={`${T.y} (m)`} value={position.y} step={step || 0.1} onCommit={(v) => setPlace(move(place, selection, position.x, v))} />
                </div>
                <div className="place-nudge">
                  <button type="button" aria-label={T.nudge.left} onClick={() => nudge(-1, 0)}>←</button>
                  <button type="button" aria-label={T.nudge.up} onClick={() => nudge(0, 1)}>↑</button>
                  <button type="button" aria-label={T.nudge.down} onClick={() => nudge(0, -1)}>↓</button>
                  <button type="button" aria-label={T.nudge.right} onClick={() => nudge(1, 0)}>→</button>
                </div>
              </>
            )}
            {area && (
              <>
                <div className="place-pair">
                  <NumberField label={`${T.width} (m)`} value={area.w} min={tape ? MIN_TAPE : 0.1} onCommit={(v) => setPlace(resize(place, selection, v, area.h))} />
                  <NumberField label={`${T.depth} (m)`} value={area.h} min={tape ? MIN_TAPE : 0.1} onCommit={(v) => setPlace(resize(place, selection, area.w, v))} />
                </div>
                {piece && (
                  <>
                    <NumberField label={T.rise} value={piece.rise} step={0.05} min={LIMITS.rise.min} max={LIMITS.rise.max} onCommit={(v) => setPlace(shapeTerrain(place, selection, { rise: v }))} />
                    {piece.kind === 'ramp' && (
                      <>
                        <label className="place-field">
                          <span>{T.uphill}</span>
                          <select
                            value={FACINGS.find((f) => Math.abs(f.dir - (piece.dir ?? 0)) < 0.001)?.key ?? 'right'}
                            onChange={(e) => {
                              const next = FACINGS.find((f) => f.key === e.target.value);
                              if (next) setPlace(shapeTerrain(place, selection, { dir: next.dir }));
                            }}
                          >
                            {FACINGS.map((f) => <option key={f.key} value={f.key}>{T.downhillDirs[f.key]}</option>)}
                          </select>
                        </label>
                        <p className="muted">{T.steepness(steepnessOf(piece))}</p>
                      </>
                    )}
                  </>
                )}
                {turnable && (
                  <>
                    <NumberField label={T.turn} value={degreesOf(turnable)} step={TURN_STEP_DEG} onCommit={(v) => setPlace(rotate(place, selection, v))} />
                    <div className="place-pair">
                      <button type="button" aria-label={T.turnLeft} onClick={() => setPlace(rotate(place, selection, degreesOf(turnable) + TURN_STEP_DEG))}>⟲ {TURN_STEP_DEG}°</button>
                      <button type="button" aria-label={T.turnRight} onClick={() => setPlace(rotate(place, selection, degreesOf(turnable) - TURN_STEP_DEG))}>⟳ {TURN_STEP_DEG}°</button>
                    </div>
                  </>
                )}
                <div className="row">
                  <button type="button" onClick={() => apply(duplicate(place, selection))}>{T.tools.duplicate}</button>
                  <button type="button" className="danger" onClick={deleteSelected}>{T.tools.delete}</button>
                </div>
              </>
            )}
            {selection?.type === 'goal' && (
              <NumberField label={T.radius} value={place.goal.r} step={0.05} min={0.05} max={5} onCommit={(v) => setPlace({ ...place, goal: { ...place.goal, r: v } })} />
            )}
            {selection?.type === 'start' && (
              <>
                <label className="place-field">
                  <span>{T.facing}</span>
                  <select
                    value={facing}
                    onChange={(e) => {
                      const next = FACINGS.find((f) => f.key === e.target.value);
                      if (next) setPlace({ ...place, start: { ...place.start, dir: next.dir } });
                    }}
                  >
                    {FACINGS.map((f) => <option key={f.key} value={f.key}>{T.facings[f.key]}</option>)}
                    {facing === 'other' && <option value="other">{T.facingOther}</option>}
                  </select>
                </label>
                <NumberField
                  label={`${T.startSpeed} (m/s)`} value={place.start.speed ?? 0} step={0.1} min={0} max={LIMITS.speed.max}
                  onCommit={(v) => {
                    const { speed: _old, ...start } = place.start;
                    setPlace({ ...place, start: v > 0 ? { ...start, speed: v } : start });
                  }}
                />
              </>
            )}
          </section>
          <section className="card">
            <h2>{T.inRoom}</h2>
            {place.boxes.length + place.surfaces.length + (place.terrain?.length ?? 0) + (place.tape?.length ?? 0) === 0 && <p className="muted">{T.emptyRoom}</p>}
            <div className="place-list">
              {([['box', place.boxes], ['patch', place.surfaces], ['terrain', place.terrain ?? []], ['tape', (place.tape ?? []).map((t) => ({ ...t, kind: 'tape' }))]] as const).flatMap(([type, list]) => list.map((item, index) => (
                <button
                  key={`${type}-${index}`}
                  type="button"
                  className={selection?.type === type && selection.index === index ? 'primary' : ''}
                  onClick={() => setSelection({ type, index })}
                >
                  {nameOf(item.kind)} · {item.w} × {item.h} m
                </button>
              )))}
            </div>
          </section>
          <section className="card">
            <h2>{T.scene}</h2>
            <div className="place-pair">
              <NumberField label={`${T.width} (m)`} value={place.w} step={0.5} min={LIMITS.placeSize.min} max={LIMITS.placeSize.max} onCommit={(v) => setPlace(resizeRoom(place, v, place.h))} />
              <NumberField label={`${T.depth} (m)`} value={place.h} step={0.5} min={LIMITS.placeSize.min} max={LIMITS.placeSize.max} onCommit={(v) => setPlace(resizeRoom(place, place.w, v))} />
            </div>
            <label className="place-field">
              <span>{T.floor}</span>
              <select value={place.surface} onChange={(e) => setPlace({ ...place, surface: e.target.value })}>
                {(['dry', 'wet', 'soapy', 'ice'] as const).map((s) => <option key={s} value={s}>{TEXT.surfaces[s]}</option>)}
                {!['dry', 'wet', 'soapy', 'ice'].includes(place.surface) && <option value={place.surface}>{nameOf(place.surface)}</option>}
              </select>
            </label>
            {place.terrain ? <p className="muted">{T.slopeOrRamp}</p> : <NumberField
              label={T.slope} value={place.slope?.deg ?? 0} step={1} min={0} max={LIMITS.slope.max}
              onCommit={(v) => {
                const { slope, ...level } = place;
                setPlace(v > 0 ? { ...level, slope: { deg: Math.max(LIMITS.slope.min, v), dir: slope?.dir ?? Math.PI } } : level);
              }}
            />}
            {place.slope && (
              <label className="place-field">
                <span>{T.downhill}</span>
                <select
                  value={FACINGS.find((f) => Math.abs(f.dir - place.slope!.dir) < 0.001)?.key ?? 'left'}
                  onChange={(e) => {
                    const next = FACINGS.find((f) => f.key === e.target.value);
                    if (next) setPlace({ ...place, slope: { deg: place.slope!.deg, dir: next.dir } });
                  }}
                >
                  {FACINGS.map((f) => <option key={f.key} value={f.key}>{T.downhillDirs[f.key]}</option>)}
                </select>
              </label>
            )}
            <div className="place-later"><span>{T.lighting}</span><Later /></div>
            <div className="place-later"><span>{T.physics}</span><Later /></div>
          </section>
        </div>
      </div>
    </div>
  );
}
