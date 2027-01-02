import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { LIMITS, assembleScene, missingParts, mountOf, quarters } from '../../engine/index';
import type { Assembly, Slot } from '../../engine/index';
import { isWired } from '../../engine/types';
import type { Mount, MountedPart, RobotInfo, Scene } from '../../engine/types';
import { TEXT } from '../../i18n/en';
import { catalogue } from '../../parts/catalogue';
import { BuildViewport } from '../../scene3d/BuildViewport';
import type { BuildRequest } from '../../scene3d/BuildViewport';
import { partModel } from '../../scene3d/build-models';
import { renderThumbnails } from '../../scene3d/place-models';
import { ExitFullscreenIcon, FitIcon, FullscreenIcon, MinusIcon, PlusIcon, RedoIcon, UndoIcon } from '../icons';
import { NumberField } from '../place/NumberField';
import { deleteBuild, loadBuilds, loadViewSettings, saveBuild, saveViewSettings } from '../storage';
import type { ViewSettings } from '../storage';
import { starters } from '../../parts/places';
import { CATEGORIES, DEFAULT_LOAD, PRESET_NAMES, SLOT_CATEGORY, VIEWS } from './constants';
import type { Category, MountPreset } from './constants';
import {
  aboutOf, batteryVolts, chassisOf, choicesFor, cm, fitted, grams, isMovable, massOf, movableMounts, movePart, nameOf,
  presetMount, quantityOf, shapeOf, slotName, slotsOf, sourceOf, turnsOf, wheelRadiusOf,
} from './helpers';
import './build.css';

interface Props {
  scene: Scene;
  /** A workshop robot that is still missing a needed part, or null. */
  draft: Assembly | null;
  robotInfo: RobotInfo | null;
  profileId: string;
  /** Goes up when sync changes what is saved. */
  savedVersion: number;
  banners: ReactNode;
  onChange: (next: Scene, draft: Assembly | null) => void;
  onStartEmpty: () => void;
  onContinue: () => void;
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  redoCount: number;
  onUndo: () => void;
  onRedo: () => void;
}

const T = TEXT.build;

export function BuildScreen(props: Props) {
  const { scene, draft, robotInfo, onChange } = props;
  const wired = isWired(scene.robot);
  const parts = fitted(scene, draft);
  const slots = slotsOf(scene, parts);
  const missing = draft ? missingParts(draft) : [];
  const info = draft ? null : robotInfo;
  const [picked, setPicked] = useState<Slot>('sensor');
  const chosen = parts[picked];
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<Category>('all');
  const [tab, setTab] = useState<keyof typeof T.tabs>('assembly');
  const [showGrid, setShowGrid] = useState(true);
  const [exploded, setExploded] = useState(false);
  const [showSource, setShowSource] = useState(false);
  const [request, setRequest] = useState<BuildRequest>({ view: 'persp', zoom: 1, nonce: 0 });
  const stageRef = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<'move'>('move');
  const [noRoom, setNoRoom] = useState(false);
  const [settings, setSettings] = useState<ViewSettings>(loadViewSettings);
  const [panel, setPanel] = useState<'builds' | 'settings' | null>(null);
  const [showLearn, setShowLearn] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [saved, setSaved] = useState(0);

  useEffect(() => {
    const onFullscreen = () => setIsFullscreen(document.fullscreenElement === stageRef.current);
    document.addEventListener('fullscreenchange', onFullscreen);
    return () => document.removeEventListener('fullscreenchange', onFullscreen);
  }, []);
  const builds = useMemo(() => loadBuilds(props.profileId, catalogue, starters.kitchen), [props.profileId, props.savedVersion, saved]);

  const pictures = useMemo(() => {
    // Pictures for every part, whatever is fitted now.
    const choices = choicesFor(scene, {});
    const bare = slots.filter((slot) => !choices.some((c) => c.slot === slot));
    const keys = [...choices.map((c) => `${c.slot}:${c.id}`), ...bare];
    const all = renderThumbnails([
      ...choices.map((c) => () => partModel(c.slot, c.id, c.slot === 'chassis' ? chassisOf(scene, c.id) : null)),
      ...bare.map((slot) => () => partModel(slot, '', null)),
    ], 220, 160);
    return Object.fromEntries(keys.map((key, i) => [key, all[i]]));
  }, [wired]);

  const picture = (slot: Slot, id: string | undefined) => {
    const src = pictures[`${slot}:${id}`] ?? pictures[slot] ?? pictures[`${slot}:${choicesFor(scene, parts).find((c) => c.slot === slot)?.id}`];
    return <span className="build-thumb">{src ? <img src={src} alt="" /> : null}</span>;
  };

  /** Fits the parts into the robot, or keeps them as a draft while something needed is missing. */
  const fit = (next: Assembly) => {
    const built = assembleScene(scene, next, catalogue);
    if (built) onChange(built, null);
    else onChange(scene, next);
  };

  const choose = (slot: Slot, id: string) => {
    setPicked(slot);
    if (parts[slot] === id) return;
    if (wired) fit({ ...parts, [slot]: id });
    else if (slot === 'chassis') {
      const { mounts: _old, ...robot } = scene.robot;
      onChange({ ...scene, robot: { ...robot, chassis: id } }, null);
    }
    else onChange({ ...scene, robot: { ...scene.robot, sensors: [id] } }, null);
  };

  const removable = (slot: Slot) => Boolean(parts[slot]) && slot !== 'caster' && (wired || slot === 'sensor');
  const removePart = (slot: Slot) => {
    if (wired) {
      const { [slot]: _removed, ...rest } = parts;
      fit(rest);
    } else {
      const { sensor: _gone, ...mounts } = scene.robot.mounts ?? {};
      const { mounts: _old, ...robot } = scene.robot;
      onChange({ ...scene, robot: { ...robot, ...(Object.keys(mounts).length > 0 ? { mounts } : {}), sensors: [] } }, null);
    }
  };

  const move = (part: MountedPart, mount: Mount) => {
    const next = movePart(scene, part, mount);
    setNoRoom(!next);
    if (next && JSON.stringify(next) !== JSON.stringify(scene)) onChange(next, draft);
  };
  const movable = !draft && isMovable(scene, picked) ? picked : null;
  const mounted = movable && chassisOf(scene, parts.chassis) ? mountOf(scene.robot, chassisOf(scene, parts.chassis)!, movable) : null;
  const preset = movable && mounted ? PRESET_NAMES.find((name) => {
    const at = presetMount(scene, movable, name);
    return at && Math.abs(at.forward - mounted.forward) < 0.002 && Math.abs(at.left - mounted.left) < 0.002;
  }) : undefined;
  const rotate = () => {
    if (!movable || !mounted) return;
    const turns = turnsOf(scene, movable);
    // A turn that does not fit is skipped.
    for (let i = 1; i < turns.length; i++) {
      const turn = turns[(turns.indexOf(quarters(mounted.turn)) + i) % turns.length];
      if (movePart(scene, movable, { ...mounted, turn: (turn * Math.PI) / 2 })) {
        move(movable, { ...mounted, turn: (turn * Math.PI) / 2 });
        return;
      }
    }
    setNoRoom(true);
  };

  const setLoad = (key: 'mass' | 'width' | 'base', value: number) => {
    if (scene.robot.load) onChange({ ...scene, robot: { ...scene.robot, load: { ...scene.robot.load, [key]: value } } }, draft);
  };

  const changeSettings = (next: Partial<ViewSettings>) => {
    const merged = { ...settings, ...next };
    setSettings(merged);
    saveViewSettings(merged);
  };
  const keepBuild = () => {
    saveBuild(props.profileId, T.buildName(builds.length + 1, parts.chassis ? nameOf(scene, 'chassis', parts.chassis) : ''), scene.robot);
    setSaved((n) => n + 1);
  };

  const view = (next: Partial<BuildRequest>) => setRequest((r) => ({ ...r, ...next, nonce: r.nonce + 1 }));
  const snapshot = () => {
    const canvas = stageRef.current?.querySelector('canvas');
    if (!canvas) return;
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = 'my-robot.png';
    link.click();
  };

  const wanted = search.trim().toLowerCase();
  const inLibrary = (name: string, group: Category) =>
    (category === 'all' || category === group) && name.toLowerCase().includes(wanted);
  const cards = choicesFor(scene, parts).filter((c) => inLibrary(c.name, SLOT_CATEGORY[c.slot]));

  const chassis = chassisOf(scene, parts.chassis);
  const radius = wheelRadiusOf(scene, parts.wheels);
  const volts = batteryVolts(scene, parts.battery);
  const partsMass = slots.reduce((sum, slot) => sum + massOf(slot, parts), 0);
  const size = chassis ? `${Math.round(chassis.length * 100)} × ${Math.round((info?.width ?? chassis.width) * 100)} × ${Math.round(chassis.deckHeight * 100)} cm` : '–';
  const status = !info ? ['chip-status-err', T.notValid] : info.fallsOver ? ['chip-status-err', T.unstable] : ['chip-status-ok', T.valid];

  return (
    <div className="build-screen">
      <div className="build-head">
        <div>
          <h2>{T.title}</h2>
          <p className="muted">{T.subtitle}</p>
        </div>
        <button type="button" className="primary" disabled={Boolean(draft)} onClick={props.onContinue}>{T.continue} →</button>
      </div>
      {draft && <div className="banner warn">{T.incomplete(missing.map(slotName).join(', '))}</div>}
      {props.banners}

      <div className="build-grid">
        <div className="build-left">
          <section className="card">
            <h2>{T.library}</h2>
            <input type="search" aria-label={T.search} placeholder={T.search} value={search} onChange={(e) => setSearch(e.target.value)} />
            <div className="build-tabs">
              {CATEGORIES.map((key) => (
                <button key={key} type="button" className={category === key ? 'primary' : ''} onClick={() => setCategory(key)}>{T.categories[key]}</button>
              ))}
            </div>
            <div className="build-cards">
              {cards.map((c) => (
                <button
                  key={`${c.slot}:${c.id}`}
                  type="button"
                  className={`build-card ${parts[c.slot] === c.id ? 'on' : ''}`}
                  aria-pressed={parts[c.slot] === c.id}
                  onClick={() => choose(c.slot, c.id)}
                >
                  {picture(c.slot, c.id)}
                  <span>{c.name}</span>
                </button>
              ))}
            </div>
            {cards.length === 0 && <p className="muted">{T.noMatch}</p>}
            {!wired && <p className="muted">{T.fixedRobot}</p>}
            <button type="button" onClick={props.onStartEmpty}>{wired ? T.startEmpty : T.makeFromParts}</button>
            <button type="button" aria-expanded={panel === 'builds'} onClick={() => setPanel(panel === 'builds' ? null : 'builds')}>
              {T.myParts} ({builds.length})
            </button>
            {panel === 'builds' && (
              <div className="build-list">
                <button type="button" disabled={Boolean(draft)} onClick={keepBuild}>{T.saveBuild}</button>
                {builds.length === 0 && <p className="muted">{T.noBuilds}</p>}
                {builds.map((b) => (
                  <div key={b.id} className="build-row">
                    <span className="build-saved">{b.title}</span>
                    <button type="button" onClick={() => onChange({ ...scene, v: isWired(b.robot) ? 2 : 1, robot: structuredClone(b.robot) }, null)}>{T.useBuild}</button>
                    <button type="button" className="build-remove" aria-label={T.deleteBuild(b.title)} onClick={() => { deleteBuild(b.id); setSaved((n) => n + 1); }}>✕</button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        <div className="build-mid">
          <div className="build-stage" ref={stageRef}>
            <BuildViewport
              shape={shapeOf(scene, parts)} selection={picked} showGrid={showGrid} exploded={exploded} deckOff={false}
              request={request} settings={settings} onSelect={(slot) => { setPicked(slot); setNoRoom(false); }}
              movable={tool === 'move' && !draft ? movableMounts(scene) : {}} onMove={move}
            />
            <div className="build-top">
              <div className="build-tools">
                <button type="button" className={tool === 'move' ? 'primary' : ''} onClick={() => setTool('move')}>{T.tools.move}</button>
                <button type="button" disabled={!movable || turnsOf(scene, movable).length < 2} onClick={rotate}>{T.tools.rotate}</button>
                <button type="button" className={exploded ? 'primary' : ''} aria-pressed={exploded} onClick={() => setExploded((v) => !v)}>{T.tools.explode}</button>
              </div>
              <div className="build-top-right">
                <div className="build-toggles">
                  <button type="button" className={showGrid ? 'primary' : ''} aria-pressed={showGrid} onClick={() => setShowGrid((v) => !v)}>{T.grid}</button>
                  <button type="button" onClick={snapshot}>{T.snapshot}</button>
                  <button type="button" aria-expanded={panel === 'settings'} onClick={() => setPanel(panel === 'settings' ? null : 'settings')}>{T.settings}</button>
                </div>
                <div className="build-undo">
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
            {panel === 'settings' && (
              <div className="build-settings">
                <label>
                  <span>{T.background}</span>
                  <select value={settings.background} onChange={(e) => changeSettings({ background: e.target.value as ViewSettings['background'] })}>
                    {(Object.keys(T.backgrounds) as ViewSettings['background'][]).map((key) => <option key={key} value={key}>{T.backgrounds[key]}</option>)}
                  </select>
                </label>
                <button type="button" className={settings.shadows ? 'primary' : ''} aria-pressed={settings.shadows} onClick={() => changeSettings({ shadows: !settings.shadows })}>{T.shadows}</button>
                <button type="button" className={settings.labels ? 'primary' : ''} aria-pressed={settings.labels} onClick={() => changeSettings({ labels: !settings.labels })}>{T.labels}</button>
              </div>
            )}
            <div className="build-bottom">
              <div className="build-views">
                {VIEWS.map((key) => (
                  <button key={key} type="button" className={request.view === key ? 'primary' : ''} onClick={() => view({ view: key, zoom: 1 })}>{T.views[key]}</button>
                ))}
              </div>
              <div className="build-zoom">
                <button type="button" className="icon-btn" aria-label={T.tools.zoomIn} title={T.tools.zoomIn} onClick={() => view({ zoom: Math.min(3, request.zoom * 1.25) })}><PlusIcon /></button>
                <button type="button" className="icon-btn" aria-label={T.tools.zoomOut} title={T.tools.zoomOut} onClick={() => view({ zoom: Math.max(0.5, request.zoom / 1.25) })}><MinusIcon /></button>
                <button type="button" className="icon-btn" aria-label={T.tools.fit} title={T.tools.fit} onClick={() => view({ zoom: 1 })}><FitIcon /></button>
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
            <div className="build-tabs">
              {(Object.keys(T.tabs) as (keyof typeof T.tabs)[]).map((key) => (
                <button key={key} type="button" className={tab === key ? 'primary' : ''} onClick={() => setTab(key)}>{T.tabs[key]}</button>
              ))}
            </div>
            {tab === 'assembly' && (
              <ol className="build-steps">
                {slots.map((slot, i) => (
                  <li key={slot} className="build-step-item">
                    <button type="button" className={`build-step ${picked === slot ? 'on' : ''}`} onClick={() => setPicked(slot)}>
                      <span className={`build-tick ${parts[slot] ? 'done' : ''}`} aria-hidden="true">{parts[slot] ? '✓' : ''}</span>
                      {picture(slot, parts[slot])}
                      <span>{i + 1}. {slotName(slot)}</span>
                    </button>
                    {removable(slot) && (
                      <button type="button" className="build-step-remove" aria-label={T.remove(slotName(slot))} title={T.remove(slotName(slot))} onClick={() => removePart(slot)}>✕</button>
                    )}
                  </li>
                ))}
              </ol>
            )}
            {tab === 'bom' && (
              <table className="build-table">
                <thead><tr><th>{T.bom.part}</th><th>{T.bom.choice}</th><th>{T.bom.qty}</th>{wired && <th>{T.bom.mass}</th>}</tr></thead>
                <tbody>
                  {slots.map((slot) => (
                    <tr key={slot}>
                      <td>{slotName(slot)}</td>
                      <td>{parts[slot] ? nameOf(scene, slot, parts[slot]!) : T.missing}</td>
                      <td>{parts[slot] ? quantityOf(slot, parts) : 0}</td>
                      {wired && <td>{parts[slot] ? grams(massOf(slot, parts)) : '–'}</td>}
                    </tr>
                  ))}
                  {wired && <tr><th colSpan={3}>{T.bom.total}</th><th>{grams(partsMass)}</th></tr>}
                </tbody>
              </table>
            )}
            {tab === 'dimensions' && (
              <div className="build-facts">
                {chassis && (
                  <>
                    <span>{T.dims.length}<strong>{cm(chassis.length)}</strong></span>
                    <span>{T.dims.width}<strong>{cm(chassis.width)}</strong></span>
                    <span>{T.dims.deck}<strong>{cm(chassis.deckHeight)}</strong></span>
                    <span>{T.dims.clearance}<strong>{cm(chassis.clearance)}</strong></span>
                    <span>{T.dims.track}<strong>{cm(chassis.trackWidth)}</strong></span>
                    <span>{T.dims.base}<strong>{cm(chassis.wheelBase)}</strong></span>
                  </>
                )}
                {radius !== null && <span>{T.dims.wheel}<strong>{cm(2 * radius)}</strong></span>}
                {info && <span>{T.dims.overall}<strong>{cm(info.width)}</strong></span>}
              </div>
            )}
            {tab === 'functionality' && (
              info ? (
                <div className="build-facts">
                  <span>{T.does.speed}<strong>{info.topSpeed.toFixed(2)} m/s</strong></span>
                  <span>{T.does.sees}<strong>{scene.robot.sensors.length > 0 ? `${info.sensorRange} m` : T.does.noSensor}</strong></span>
                  <span>{T.does.balance}<strong>{info.fallsOver ? T.does.tips : T.does.steady}</strong></span>
                  <span>{T.does.braking}<strong>{info.tipLimits.braking.toFixed(2)} m/s²</strong></span>
                </div>
              ) : <p className="muted">{T.finishFirst}</p>
            )}
          </section>
        </div>

        <div className="build-right">
          <section className="card">
            <div className="card-header">
              <h2>{T.summary}</h2>
              <span className={status[0]}>{status[1]}</span>
            </div>
            <div className="build-facts three">
              <span>{T.weight}<strong>{info ? `${info.mass.toFixed(2)} kg` : grams(partsMass)}</strong></span>
              <span>{T.size}<strong>{size}</strong></span>
              <span>{T.power}<strong>{volts === null ? '–' : `${volts.toFixed(1)} V`}</strong></span>
            </div>
          </section>

          <section className="card">
            <div className="card-header">
              <h2>{T.selected}</h2>
              {removable(picked) && (
                <button type="button" className="danger" onClick={() => removePart(picked)}>{T.remove(slotName(picked))}</button>
              )}
            </div>
            {!chosen && <p className="muted">{slotName(picked)}: {T.missing}</p>}
            {chosen && (
              <>
                <div className="build-picked">
                  {picture(picked, chosen)}
                  <div>
                    <strong>{nameOf(scene, picked, chosen)}</strong>
                    <p className="muted">{aboutOf(scene, picked, chosen)}</p>
                  </div>
                </div>
                <div className="row">
                  <button type="button" aria-expanded={showSource} onClick={() => setShowSource((v) => !v)}>{T.datasheet}</button>
                  <button type="button" aria-expanded={showLearn} onClick={() => setShowLearn((v) => !v)}>{T.learnMore}</button>
                </div>
                {showLearn && <p>{T.learn[picked]}</p>}
                {showSource && <p className="muted">{sourceOf(scene, picked, chosen)}</p>}
                {movable && mounted ? (
                  <>
                    <label className="place-field">
                      <span>{T.mounting}</span>
                      <select
                        aria-label={T.mountLabel}
                        value={preset ?? 'custom'}
                        onChange={(e) => {
                          const at = presetMount(scene, movable, e.target.value as MountPreset);
                          if (at) move(movable, at);
                        }}
                      >
                        {PRESET_NAMES.map((name) => <option key={name} value={name}>{T.presets[name]}</option>)}
                        {!preset && <option value="custom">{T.custom}</option>}
                      </select>
                    </label>
                    <div className="build-facts">
                      <NumberField label={T.forward} value={Math.round(mounted.forward * 1000) / 10} step={0.5} onCommit={(v) => move(movable, { ...mounted, forward: v / 100 })} />
                      <NumberField label={T.leftward} value={Math.round(mounted.left * 1000) / 10} step={0.5} onCommit={(v) => move(movable, { ...mounted, left: v / 100 })} />
                    </div>
                    {turnsOf(scene, movable).length > 1 && (
                      <label className="place-field">
                        <span>{T.rotation}</span>
                        <select value={quarters(mounted.turn)} onChange={(e) => move(movable, { ...mounted, turn: (Number(e.target.value) * Math.PI) / 2 })}>
                          {turnsOf(scene, movable).map((turn) => <option key={turn} value={turn}>{T.facing[turn as keyof typeof T.facing]}</option>)}
                        </select>
                      </label>
                    )}
                    {noRoom && <div className="banner warn" role="status">{T.noRoom}</div>}
                    <p className="muted">{movable === 'sensor' ? T.lookNote : `${T.balanceNote} ${T.turnNote}`}</p>
                  </>
                ) : (
                  <>
                    <div className="build-later"><span>{T.mounting}</span><strong>{T.mounts[picked]}</strong></div>
                    <p className="muted">{draft ? T.draftNote : T.fixedNote}</p>
                  </>
                )}
              </>
            )}
          </section>

          <section className="card">
            <h2>{T.load}</h2>
            <button
              type="button"
              className={`list-item ${scene.robot.load ? 'active' : ''}`}
              aria-pressed={Boolean(scene.robot.load)}
              onClick={() => onChange({ ...scene, robot: { ...scene.robot, load: scene.robot.load ? null : { ...DEFAULT_LOAD } } }, draft)}
            >
              <div className="list-item-main">
                <strong>{T.loadOn}</strong>
                <span>{scene.robot.load ? `${scene.robot.load.mass} kg` : T.noLoad}</span>
              </div>
            </button>
            {scene.robot.load && (
              <div className="build-facts three">
                <NumberField label={TEXT.labels.loadMass} value={scene.robot.load.mass} step={0.5} min={LIMITS.load.mass.min} max={LIMITS.load.mass.max} onCommit={(v) => setLoad('mass', v)} />
                <NumberField label={TEXT.labels.loadWidth} value={scene.robot.load.width} step={0.02} min={LIMITS.load.width.min} max={LIMITS.load.width.max} onCommit={(v) => setLoad('width', v)} />
                <NumberField label={TEXT.labels.loadBase} value={scene.robot.load.base} step={0.05} min={LIMITS.load.base.min} max={LIMITS.load.base.max} onCommit={(v) => setLoad('base', v)} />
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
