import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactElement } from 'react';
import { LIMITS, checkScene, installProgram, openSceneText } from './engine/index';
import type { Assembly } from './engine/index';
import { isWired } from './engine/types';
import type { Fault, RunOutput, Scene } from './engine/types';
import { TEXT, formatCause, formatIssue, formatWarning } from './i18n/en';
import { catalogue } from './parts/catalogue';
import { blankPlace, starters } from './parts/places';
import { workshopStarters } from './parts/workshop';
import { Viewport3D } from './scene3d/Viewport3D';
import { CloseIcon, MenuIcon, MoonIcon, RedoIcon, SunIcon, UndoIcon } from './ui/icons';
import { BuildScreen } from './ui/build/BuildScreen';
import { PlaceScreen } from './ui/place/PlaceScreen';
import type { Environment } from './ui/place/constants';
import { ProgramPanel } from './ui/ProgramPanel';
import { WiringScreen } from './ui/wiring/WiringScreen';
import { RulesScreen } from './ui/rules/RulesScreen';
import { missions } from './parts/missions';
import type { Mission } from './parts/missions';
import {
  applyMeasuredGap,
  applyMeasuredLoad,
  applyMeasuredSurface,
  clearMeasuredSurface,
  computeFitCheck,
  computeSlipperyGrip,
  rankGroupGuesses,
} from './ui/reality-checks';
import { runSimulation } from './ui/sim-runner';
import {
  decodeSceneHash,
  encodeSceneHash,
  loadProfiles,
  loadSavedCreations,
  saveCreation,
  renameCreation,
  deleteCreation,
} from './ui/storage';
import type { SavedCreation } from './ui/storage';
import { api } from './api/endpoints';
import { AccountDialog } from './ui/account/AccountDialog';
import { useAccount } from './ui/account/useAccount';
import { ChallengesDialog } from './ui/challenges/ChallengesDialog';
import type { CameraMode, DepthLevel, GroupGuess, TabId } from './ui/types';

export const DEFAULT_THEME: 'light' | 'dark' = 'light';

const STEP_ICONS: Record<TabId, ReactElement> = {
  place: (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  ),
  build: (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M15 4a5 5 0 0 0-5 6.5L4 16.5 7.5 20l6-6A5 5 0 0 0 20 9l-3 3-4-1-1-4z" />
    </svg>
  ),
  wiring: (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 15l6-6M8 10l-3 3a4 4 0 0 0 6 6l3-3M16 14l3-3a4 4 0 0 0-6-6l-3 3" />
    </svg>
  ),
  rules: (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 6l-4 6 4 6M15 6l4 6-4 6" />
    </svg>
  ),
  predict: (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  ),
  run: (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polygon points="7,5 19,12 7,19" />
    </svg>
  ),
  checks: (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  ),
};

interface Step { scene: Scene; draft: Assembly | null; starterKey: string }

function inferStarterKey(scene: Scene): string {
  if (isWired(scene.robot)) {
    // Only an untouched exercise takes its name. Any other wired robot is the user's own.
    const robot = JSON.stringify(scene.robot);
    return Object.entries(workshopStarters).find(([, s]) => JSON.stringify(s.robot) === robot)?.[0] ?? 'unknown';
  }
  const pack = scene.place.pack;
  return pack === 'kitchen' || pack === 'hospital' || pack === 'library' ? pack : 'unknown';
}

export function App() {
  const initialHash = useMemo(() => {
    if (typeof window !== 'undefined' && window.location.hash.startsWith('#scene=')) {
      return decodeSceneHash(window.location.hash, catalogue);
    }
    return null;
  }, []);

  const [theme, setTheme] = useState<'light' | 'dark'>(DEFAULT_THEME);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [depth, setDepth] = useState<DepthLevel>('junior');
  const [tab, setTab] = useState<TabId>('place');
  const [scene, setScene] = useState<Scene>(() =>
    initialHash?.ok && initialHash.scene ? initialHash.scene : structuredClone(starters.kitchen),
  );
  const [starterKey, setStarterKey] = useState<string>(() =>
    initialHash?.ok && initialHash.scene ? inferStarterKey(initialHash.scene) : 'kitchen',
  );
  // A workshop robot that is still missing a needed part. The scene keeps the last complete robot.
  const [draft, setDraft] = useState<Assembly | null>(null);
  const [undoStack, setUndoStack] = useState<Step[]>([]);
  const [redoStack, setRedoStack] = useState<Step[]>([]);
  const [profiles] = useState(() => loadProfiles());
  const [localProfileId, setLocalProfileId] = useState(() => loadProfiles()[0]?.id || 'default');
  const session = useAccount();
  // A signed-in account is its own profile, so its work never mixes with this device's.
  const profileId = session.account?.id ?? localProfileId;
  const [savedCreations, setSavedCreations] = useState<SavedCreation[]>(() => loadSavedCreations(profileId, catalogue));
  const [dialog, setDialog] = useState<'account' | 'challenges' | null>(null);
  const [cameraMode, setCameraMode] = useState<CameraMode>('top');
  const [zoom, setZoom] = useState(1);
  const [showRoomList, setShowRoomList] = useState(false);
  const [sceneInputError, setSceneInputError] = useState<string | null>(() =>
    initialHash && !initialHash.ok ? (initialHash.error || TEXT.labels.badShareLink) : null,
  );

  // Predict + Group round state
  const [groupMode, setGroupMode] = useState(false);
  const [playerCount, setPlayerCount] = useState(2);
  const [activePlayer, setActivePlayer] = useState(0);
  const [guesses, setGuesses] = useState<GroupGuess[]>([]);
  const [pinConfirmed, setPinConfirmed] = useState(false);
  const [predictOutcome, setPredictOutcome] = useState('');
  const [predictSure, setPredictSure] = useState(true);
  const [predictionSkipped, setPredictionSkipped] = useState(false);

  // Live simulation + playback state
  const [installResult, setInstallResult] = useState<{ ok: boolean; faults: Fault[] } | null>(null);
  const [runOutput, setRunOutput] = useState<RunOutput | null>(null);
  const [runError, setRunError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [frameIdx, setFrameIdx] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [showGhost, setShowGhost] = useState(true);
  const runTokenRef = useRef(0);

  // Reality checks state
  const [slipH, setSlipH] = useState(20);
  const [slipD, setSlipD] = useState<[number, number, number]>([65, 67, 70]);
  const [fitGapCm, setFitGapCm] = useState(60);
  const [tipMassKg, setTipMassKg] = useState(10);
  const [tipHeightCm, setTipHeightCm] = useState(40);
  const [tipBaseCm, setTipBaseCm] = useState(55);

  const check = useMemo(() => checkScene(scene, catalogue), [scene]);

  const maxIdx = useMemo(() => {
    if (!runOutput?.ok) return 0;
    const ghostLen = showGhost && runOutput.ghost ? runOutput.ghost.frames.length : 0;
    return Math.max(0, Math.max(runOutput.frames.length, ghostLen) - 1);
  }, [runOutput, showGhost]);

  // 20 fps playback timer
  useEffect(() => {
    if (!playing || !runOutput?.ok) return;
    const id = setInterval(() => {
      setFrameIdx((idx) => {
        if (idx >= maxIdx) {
          setPlaying(false);
          return idx;
        }
        return idx + 1;
      });
    }, 50);
    return () => clearInterval(id);
  }, [playing, runOutput, maxIdx]);

  const currentFrame = runOutput?.ok
    ? runOutput.frames[Math.min(frameIdx, runOutput.frames.length - 1)] ?? null
    : null;
  const currentGhostFrame = showGhost && runOutput?.ok && runOutput.ghost
    ? runOutput.ghost.frames[Math.min(frameIdx, runOutput.ghost.frames.length - 1)] ?? null
    : null;

  const resetRunState = () => {
    runTokenRef.current++;
    setRunning(false);
    setPlaying(false);
    setRunOutput(null);
    setRunError(null);
    setFrameIdx(0);
  };

  const commitScene = (next: Scene, nextDraft: Assembly | null = draft) => {
    resetRunState();
    setInstallResult(null);
    setUndoStack((u) => [...u.slice(-49), { scene, draft, starterKey }]);
    setRedoStack([]);
    setScene(next);
    setDraft(nextDraft);
  };

  const restore = (step: Step) => {
    resetRunState();
    setInstallResult(null);
    setScene(step.scene);
    setDraft(step.draft);
    // Otherwise an undone exercise would open under the next one's name, with its answers showing.
    setStarterKey(step.starterKey);
    // Undo must not leave an unfinished robot open on a step that needs a whole one.
    if (step.draft && tab !== 'place') setTab('build');
  };

  const handleUndo = () => {
    const prev = undoStack[undoStack.length - 1];
    if (!prev) return;
    setUndoStack((u) => u.slice(0, -1));
    setRedoStack((r) => [...r, { scene, draft, starterKey }]);
    restore(prev);
  };

  const handleRedo = () => {
    const next = redoStack[redoStack.length - 1];
    if (!next) return;
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((u) => [...u, { scene, draft, starterKey }]);
    restore(next);
  };

  /** A workshop robot replaces the robot and its rules. The room stays as the user made it. */
  const selectWorkshop = (key: keyof typeof workshopStarters) => {
    const source = structuredClone(workshopStarters[key]);
    commitScene({ ...source, place: scene.place, pass: scene.pass }, null);
    setStarterKey(key);
    setSceneInputError(null);
    setTab('wiring');
  };

  /**
   * A place with a ready-made robot brings that robot and its rules, because each lesson depends on them.
   * A workshop robot is the user's own work, so only the room changes.
   */
  const pickEnvironment = (key: Environment) => {
    const source = key === 'emptyRoom' ? null : structuredClone(starters[key]);
    const place = source ? source.place : structuredClone(blankPlace);
    if (source && !isWired(scene.robot)) commitScene(source);
    else commitScene({ ...scene, place, pass: source ? source.pass : scene.pass });
    if (!isWired(scene.robot)) setStarterKey(source ? key : 'unknown');
    setGuesses([]);
    setPinConfirmed(false);
    setSceneInputError(null);
  };

  /**
   * A mission brings its room and starting rules. A workshop robot is the user's own work and stays,
   * unless the mission needs the line sensor and it has none.
   */
  const selectMission = (key: Mission) => {
    const mission = structuredClone(missions[key]);
    const keep = isWired(scene.robot) && (key !== 'line' || Boolean(scene.robot.line));
    commitScene(keep ? { ...mission, v: scene.v, robot: scene.robot } : mission, null);
    if (!keep) setStarterKey('unknown');
    setGuesses([]);
    setPinConfirmed(false);
    setSceneInputError(null);
  };

  const openScene = (next: Scene) => {
    commitScene(structuredClone(next), null);
    setStarterKey(inferStarterKey(next));
    setSceneInputError(null);
  };

  const loadText = (text: string) => {
    const res = openSceneText(text, catalogue);
    if (!res.ok || !res.scene) return res.issues.map(formatIssue).join(' ');
    openScene(res.scene);
    return null;
  };

  /** A short link when signed in and the server answers; otherwise the scene travels inside the link. */
  const shareHash = async () => {
    if (session.account) {
      try {
        return `#share=${(await api.share(session.account.id, { scene, mode: 'run' })).code}`;
      } catch {
        // The long link needs no server.
      }
    }
    return encodeSceneHash(scene, 'run');
  };

  const openedShare = useRef(false);
  useEffect(() => {
    const code = window.location.hash.match(/^#share=(.+)$/)?.[1];
    if (!code || openedShare.current) return;
    openedShare.current = true;
    api.shared(code).then(
      (shared) => setSceneInputError(loadText(JSON.stringify(shared.scene))),
      () => setSceneInputError(TEXT.labels.badShareLink),
    );
  }, []);

  useEffect(() => {
    setSavedCreations(loadSavedCreations(profileId, catalogue));
  }, [profileId, session.version]);

  const copyLink = async () => {
    window.location.hash = await shareHash();
    try {
      await navigator.clipboard.writeText(window.location.href);
      return TEXT.labels.shareCopied;
    } catch {
      return TEXT.labels.shareCopyFailed;
    }
  };

  const saveScene = () => {
    // The scene still holds the last complete robot, which is not what is on the table.
    if (draft) return;
    if (JSON.stringify(savedCreations[0]?.scene) !== JSON.stringify(scene)) {
      const label = TEXT.starters[starterKey as keyof typeof TEXT.starters]?.name || TEXT.starters.unknown.name;
      setSavedCreations(saveCreation(profileId, `${label} ${new Date().toLocaleTimeString()}`, scene));
    }
  };

  const saveAndContinue = () => {
    saveScene();
    setTab('build');
  };

  /** Only the room and the robot can be worked on while a needed part is missing. */
  const isBlocked = (key: TabId) => Boolean(draft) && key !== 'place' && key !== 'build';

  /** An empty chassis table: the workshop robot with no parts chosen yet. */
  const startEmpty = () => {
    commitScene({ ...structuredClone(workshopStarters.empty), place: scene.place, pass: scene.pass }, {});
    setStarterKey('empty');
    setSceneInputError(null);
  };

  const continueFromBuild = () => {
    saveScene();
    setTab(isWired(scene.robot) ? 'wiring' : 'rules');
  };

  const setPin = (x: number, y: number) => {
    const pIdx = groupMode ? activePlayer : 0;
    setGuesses((prev) => [
      ...prev.filter((g) => g.playerIndex !== pIdx),
      { playerIndex: pIdx, x, y, label: `P${pIdx + 1}` },
    ]);
    setPinConfirmed(false);
  };

  const triggerRun = async (skipped = false) => {
    resetRunState();
    const token = runTokenRef.current;
    setPredictionSkipped(skipped);
    setTab('run');
    setRunning(true);
    try {
      const out = await runSimulation(scene, catalogue);
      if (token !== runTokenRef.current) return;
      setRunOutput(out);
      setFrameIdx(0);
      if (out.ok && out.frames.length > 1) setPlaying(true);
    } catch (err) {
      if (token !== runTokenRef.current) return;
      setRunError(err instanceof Error ? err.message : 'Simulation failed.');
    } finally {
      if (token === runTokenRef.current) setRunning(false);
    }
  };

  const visibleSteps = Object.entries(TEXT.nav) as Array<[TabId, string]>;
  const currentStepIndex = Math.max(
    0,
    visibleSteps.findIndex(([k]) => k === tab),
  );

  const activeGuess = guesses.find((g) => g.playerIndex === (groupMode ? activePlayer : 0));
  const slipResult = computeSlipperyGrip(slipH, slipD);
  const robotWidthM = check.robot?.width ?? 0.36;
  const fitResult = computeFitCheck(robotWidthM, fitGapCm);
  const atEnd = runOutput?.ok ? frameIdx >= maxIdx : false;
  const ghostMeta = runOutput?.ok && runOutput.ghost ? TEXT.beliefs[runOutput.ghost.belief] : null;
  const rankedGroup = groupMode && runOutput?.ok && atEnd ? rankGroupGuesses(guesses, runOutput.result.stop) : [];

  const renderViewportCard = (showPlaybackScrubber = false) => (
    <section className="card" aria-label="3D Place View">
      <div className="viewport-frame">
        <Viewport3D
          scene={scene}
          robotInfo={check.robot}
          frame={currentFrame}
          ghostFrame={currentGhostFrame}
          guesses={guesses}
          cameraMode={cameraMode}
          zoom={zoom}
          interactivePredict={tab === 'predict'}
          onFloorTap={setPin}
        />
        {currentFrame && (
          <div className="hud-pill" aria-live="off">
            <span>{TEXT.hud.speed(currentFrame.speed)}</span>
            <span>· {TEXT.hud.rule(currentFrame.rule)}</span>
            <span>· {TEXT.surfaces[currentFrame.surface as keyof typeof TEXT.surfaces] || currentFrame.surface}</span>
            <span>· {check.robot?.sensorFar && currentFrame.sensors?.front === check.robot.sensorFar ? TEXT.hud.sensorClear : TEXT.hud.sensorFront(currentFrame.sensors?.front ?? null)}</span>
            {currentFrame.battery !== null && <span>· {TEXT.hud.battery(currentFrame.battery)}</span>}
            {currentFrame.chipOn === false && <span className="hud-badge-slide">{TEXT.hud.chipOff}</span>}
            {currentFrame.sliding && <span className="hud-badge-slide">{TEXT.hud.sliding}</span>}
          </div>
        )}
        <div className="hud-pill-bottom">
          {(['top', 'side', 'orbit'] as CameraMode[]).map((m) => (
            <button
              key={m}
              type="button"
              className={cameraMode === m ? 'active' : ''}
              onClick={() => setCameraMode(m)}
            >
              {TEXT.camera[m]}
            </button>
          ))}
          <button type="button" onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.3).toFixed(1))))}>
            {TEXT.camera.zoomIn}
          </button>
          <button type="button" onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.3).toFixed(1))))}>
            {TEXT.camera.zoomOut}
          </button>
          <button type="button" onClick={() => { setZoom(1); setCameraMode('top'); }}>
            {TEXT.camera.zoomReset}
          </button>
        </div>
      </div>

      {showPlaybackScrubber && runOutput?.ok && (
        <div className="row" style={{ marginTop: '0.6rem', alignItems: 'center' }}>
          <button
            type="button"
            className="primary"
            onClick={() => {
              if (playing) setPlaying(false);
              else {
                if (frameIdx >= maxIdx) setFrameIdx(0);
                setPlaying(true);
              }
            }}
          >
            {playing ? TEXT.labels.pauseButton : TEXT.labels.playButton}
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setFrameIdx((i) => Math.min(maxIdx, i + 1));
            }}
          >
            {TEXT.labels.stepButton}
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false);
              setFrameIdx(0);
            }}
          >
            {TEXT.labels.resetButton}
          </button>
          <input
            type="range"
            aria-label="Simulation timeline"
            min={0}
            max={maxIdx}
            value={frameIdx}
            onChange={(e) => {
              setPlaying(false);
              setFrameIdx(Number(e.target.value));
            }}
            style={{ flex: 1, minWidth: 120 }}
          />
          <span className="muted" style={{ fontSize: '0.8rem' }}>
            {TEXT.labels.frameCounter(frameIdx + 1, maxIdx + 1)}
          </span>
        </div>
      )}

      <div className="row" style={{ marginTop: '0.5rem', justifyContent: 'space-between', alignItems: 'center' }}>
        <p className="muted" style={{ margin: 0, fontSize: '0.78rem' }}>{TEXT.app.simDisclaimer}</p>
        <button type="button" onClick={() => setShowRoomList((s) => !s)}>
          {TEXT.labels.roomListToggle}
        </button>
      </div>
      {showRoomList && (
        <ul style={{ marginTop: '0.5rem', paddingLeft: '1.1rem' }}>
          {scene.place.boxes.map((b, i) => (
            <li key={i}>{TEXT.boxes[b.kind as keyof typeof TEXT.boxes] || TEXT.boxes.unknown} #{i + 1} ({b.w}×{b.h} m)</li>
          ))}
          {scene.place.surfaces.map((s, i) => (
            <li key={`s-${i}`}>{TEXT.surfaces[s.kind as keyof typeof TEXT.surfaces] || s.kind} ({s.w}×{s.h} m)</li>
          ))}
        </ul>
      )}
    </section>
  );

  const renderStatusBanners = () => (
    <>
      {sceneInputError && <div className="banner fail">{sceneInputError}</div>}
      {runError && <div className="banner fail">{runError}</div>}
      {check.issues.map((iss, i) => (
        <div key={`iss-${i}`} className="banner fail">{formatIssue(iss)}</div>
      ))}
      {depth !== 'young' && check.warnings.map((w, i) => (
        <div key={`wrn-${i}`} className="banner warn">{formatWarning(w)}</div>
      ))}
    </>
  );

  const workspaceClass =
    tab === 'wiring'
      ? 'workspace-main wiring-layout'
      : tab === 'run'
        ? 'workspace-main run-layout'
        : tab === 'checks'
          ? 'workspace-main checks-layout'
          : 'workspace-main';

  return (
    <div className="app-shell" data-theme={theme}>
      <header className={`topbar ${mobileNavOpen ? 'menu-open' : ''}`}>
        <span className="brand-wordmark">
          Robotics<span>Flex</span>
        </span>

        <div className="topbar-end">
          <button
            type="button"
            className="topbar-theme-btn icon-btn"
            aria-label="Toggle color theme"
            title={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
            onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
          >
            {theme === 'light' ? <MoonIcon /> : <SunIcon />}
          </button>
          <button
            type="button"
            className="topbar-menu-btn icon-btn"
            aria-label={mobileNavOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={mobileNavOpen}
            aria-controls="topbar-collapse"
            onClick={() => setMobileNavOpen((v) => !v)}
          >
            {mobileNavOpen ? <CloseIcon /> : <MenuIcon />}
          </button>
        </div>

        <div id="topbar-collapse" className="topbar-collapse">
          <nav className="topbar-nav" aria-label="Primary navigation">
            <span className="nav-pill-active">Simulator</span>
            <span className="nav-later-item" aria-disabled="true" title="Planned for a later phase">
              Learn <span className="later-badge">{TEXT.labels.laterBadge}</span>
            </span>
            <button type="button" className="topbar-account" onClick={() => { setDialog('challenges'); setMobileNavOpen(false); }}>
              {TEXT.challenges.title}
            </button>
            <span className="nav-later-item" aria-disabled="true" title="Planned for a later phase">
              Projects <span className="later-badge">{TEXT.labels.laterBadge}</span>
            </span>
          </nav>

          <div className="topbar-right">
            <div className="topbar-control">
              <label htmlFor="depth-select">{TEXT.labels.whoIsPlaying}</label>
              <select
                id="depth-select"
                value={depth}
                onChange={(e) => setDepth(e.target.value as DepthLevel)}
              >
                {Object.entries(TEXT.depths).map(([k, v]) => (
                  <option key={k} value={k}>{v.label}</option>
                ))}
              </select>
            </div>
            {!session.account && (
              <div className="topbar-control">
                <label htmlFor="profile-select">{TEXT.labels.profileLabel}</label>
                <select id="profile-select" value={localProfileId} onChange={(e) => setLocalProfileId(e.target.value)}>
                  {profiles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
            )}
            <button type="button" className="topbar-account" onClick={() => { setDialog('account'); setMobileNavOpen(false); }}>
              {session.account?.nickname ?? TEXT.account.open}
            </button>
          </div>
        </div>
      </header>

      <div className="safety-strip">{TEXT.app.safetyNotice}</div>

      {dialog === 'account' && (
        <AccountDialog session={session} localProfileId={localProfileId} onClose={() => setDialog(null)} />
      )}
      {dialog === 'challenges' && (
        <ChallengesDialog
          onClose={() => setDialog(null)}
          onOpen={(next) => {
            setSceneInputError(loadText(JSON.stringify(next)));
            setTab('place');
            setDialog(null);
          }}
        />
      )}

      <nav className="stepbar-desktop" aria-label="Workflow steps">
        <div className="stepbar-pills">
          {visibleSteps.map(([k, label]) => (
            <button
              key={k}
              type="button"
              className={`step-pill ${tab === k ? 'active' : ''}`}
              disabled={isBlocked(k)}
              onClick={() => setTab(k)}
            >
              {STEP_ICONS[k]}
              {label}
            </button>
          ))}
        </div>
        {!['place', 'build', 'wiring'].includes(tab) && (
          <div className="stepbar-actions">
            <button
              type="button"
              className="icon-btn"
              disabled={undoStack.length === 0}
              onClick={handleUndo}
              aria-label={`${TEXT.labels.undoBtn} (${undoStack.length})`}
              title={`${TEXT.labels.undoBtn} (${undoStack.length})`}
            >
              <UndoIcon />
            </button>
            <button
              type="button"
              className="icon-btn"
              disabled={redoStack.length === 0}
              onClick={handleRedo}
              aria-label={`${TEXT.labels.redoBtn} (${redoStack.length})`}
              title={`${TEXT.labels.redoBtn} (${redoStack.length})`}
            >
              <RedoIcon />
            </button>
          </div>
        )}
      </nav>

      <nav className="stepbar-phone" aria-label="Mobile workflow steps">
        <div className="stepbar-phone-row">
          <button
            type="button"
            disabled={currentStepIndex <= 0}
            onClick={() => setTab(visibleSteps[Math.max(0, currentStepIndex - 1)][0])}
          >
            Back
          </button>
          <strong>
            {currentStepIndex + 1} of {visibleSteps.length} · {visibleSteps[currentStepIndex]?.[1]}
          </strong>
          <button
            type="button"
            className="primary"
            disabled={currentStepIndex >= visibleSteps.length - 1 || isBlocked(visibleSteps[currentStepIndex + 1][0])}
            onClick={() => setTab(visibleSteps[Math.min(visibleSteps.length - 1, currentStepIndex + 1)][0])}
          >
            Next
          </button>
        </div>
        <div className="stepbar-phone-dots" aria-hidden="true">
          {visibleSteps.map(([k], idx) => (
            <span key={k} className={`stepbar-phone-dot ${idx <= currentStepIndex ? 'active' : ''}`} />
          ))}
        </div>
      </nav>

      <main className={workspaceClass}>
        {tab === 'place' && (
          <PlaceScreen
            scene={scene}
            robotInfo={check.robot}
            banners={renderStatusBanners()}
            saved={savedCreations}
            onChange={commitScene}
            onPickEnvironment={pickEnvironment}
            onContinue={saveAndContinue}
            onLoadText={loadText}
            onOpenSaved={openScene}
            onRenameSaved={(id, title) => { renameCreation(id, title); setSavedCreations(loadSavedCreations(profileId, catalogue)); }}
            onDeleteSaved={(id) => { deleteCreation(id); setSavedCreations(loadSavedCreations(profileId, catalogue)); }}
            onCopyLink={copyLink}
            unfinished={Boolean(draft)}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            undoCount={undoStack.length}
            redoCount={redoStack.length}
            onUndo={handleUndo}
            onRedo={handleRedo}
          />
        )}

        {tab === 'build' && (
          <BuildScreen
            scene={scene}
            draft={draft}
            robotInfo={check.robot}
            profileId={profileId}
            savedVersion={session.version}
            banners={renderStatusBanners()}
            onChange={commitScene}
            onStartEmpty={startEmpty}
            onContinue={continueFromBuild}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            undoCount={undoStack.length}
            redoCount={redoStack.length}
            onUndo={handleUndo}
            onRedo={handleRedo}
          />
        )}

        {tab === 'wiring' && (
          <WiringScreen
            scene={scene}
            exercise={starterKey}
            banners={renderStatusBanners()}
            canUndo={undoStack.length > 0}
            canRedo={redoStack.length > 0}
            undoCount={undoStack.length}
            redoCount={redoStack.length}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onChange={commitScene}
            onExercise={selectWorkshop}
            onContinue={() => { saveScene(); setTab('rules'); }}
          />
        )}

        {tab === 'rules' && (
          <RulesScreen
            scene={scene}
            robotInfo={check.robot}
            warnings={check.warnings}
            issues={check.issues}
            profileId={profileId}
            savedVersion={session.version}
            banners={renderStatusBanners()}
            installResult={installResult}
            onChange={commitScene}
            onMission={selectMission}
            onInstall={() => setInstallResult(installProgram(scene, catalogue))}
            onFix={setTab}
            onSave={saveScene}
            onShare={copyLink}
            onContinue={() => { saveScene(); setTab('predict'); }}
          />
        )}

        {tab === 'predict' && (
          <>
            <section className="card col-left" aria-label="Predict controls">
              <h3>{TEXT.labels.predictTitle}</h3>
              <p className="muted">{TEXT.labels.predictTapHint}</p>
              {!activeGuess && (
                <div className="banner warn">{TEXT.labels.pinNotPlaced}</div>
              )}
              <div className="row" style={{ marginBottom: '0.5rem' }}>
                <label>
                  <input
                    type="checkbox"
                    checked={groupMode}
                    onChange={(e) => setGroupMode(e.target.checked)}
                    style={{ minHeight: 'auto' }}
                  />{' '}
                  {TEXT.labels.groupRoundToggle}
                </label>
              </div>
              {groupMode && (
                <div className="row" style={{ marginBottom: '0.5rem' }}>
                  {Array.from({ length: playerCount }, (_, i) => (
                    <button
                      key={i}
                      type="button"
                      className={activePlayer === i ? 'primary' : ''}
                      onClick={() => setActivePlayer(i)}
                    >
                      {TEXT.labels.groupPlayerName(i + 1)}
                    </button>
                  ))}
                  {playerCount < 4 && (
                    <button type="button" onClick={() => setPlayerCount((c) => Math.min(4, c + 1))}>
                      {TEXT.labels.groupAddPlayer}
                    </button>
                  )}
                  <button type="button" onClick={() => { setGuesses([]); setPinConfirmed(false); }}>
                    {TEXT.labels.groupClear}
                  </button>
                </div>
              )}
              <div className="row">
                <div className="field" style={{ flex: 1 }}>
                  <label htmlFor="pin-x">{TEXT.labels.pinX}</label>
                  <input
                    id="pin-x"
                    type="number"
                    step="0.1"
                    min={0}
                    max={scene.place.w}
                    value={activeGuess?.x ?? scene.place.goal.x}
                    onChange={(e) => setPin(Number(e.target.value), activeGuess?.y ?? scene.place.goal.y)}
                  />
                </div>
                <div className="field" style={{ flex: 1 }}>
                  <label htmlFor="pin-y">{TEXT.labels.pinY}</label>
                  <input
                    id="pin-y"
                    type="number"
                    step="0.1"
                    min={0}
                    max={scene.place.h}
                    value={activeGuess?.y ?? scene.place.goal.y}
                    onChange={(e) => setPin(activeGuess?.x ?? scene.place.goal.x, Number(e.target.value))}
                  />
                </div>
              </div>
              <div className="row" style={{ marginBottom: '0.6rem' }}>
                <button
                  type="button"
                  className={pinConfirmed ? 'primary' : ''}
                  onClick={() => {
                    setPin(activeGuess?.x ?? scene.place.goal.x, activeGuess?.y ?? scene.place.goal.y);
                    setPinConfirmed(true);
                  }}
                >
                  {pinConfirmed ? TEXT.labels.pinConfirmed : TEXT.labels.pinConfirm}
                </button>
                <button type="button" onClick={() => { setGuesses([]); setPinConfirmed(false); }}>
                  {TEXT.labels.pinClear}
                </button>
              </div>
            </section>

            <div className="col-mid">{renderViewportCard(false)}</div>

            <section className="card col-right" aria-label="Prediction outcome and run">
              {renderStatusBanners()}
              {activeGuess && (
                <div className="banner ok" style={{ marginBottom: '0.6rem' }}>
                  {TEXT.labels.pinCoords(activeGuess.x, activeGuess.y)}
                </div>
              )}
              <div className="field">
                <label htmlFor="predict-outcome">{TEXT.labels.predictOutcomeLabel}</label>
                <select id="predict-outcome" value={predictOutcome} onChange={(e) => setPredictOutcome(e.target.value)}>
                  <option value="">{TEXT.labels.predictChoosePlaceholder}</option>
                  {(['passed', 'hit', 'tipped', 'stopped_outside_goal'] as const).map((o) => (
                    <option key={o} value={o}>{TEXT.outcomes[o]}</option>
                  ))}
                </select>
              </div>
              <div className="row" style={{ marginBottom: '0.6rem' }}>
                <button type="button" className={predictSure ? 'primary' : ''} onClick={() => setPredictSure(true)}>
                  {TEXT.labels.predictSure}
                </button>
                <button type="button" className={!predictSure ? 'primary' : ''} onClick={() => setPredictSure(false)}>
                  {TEXT.labels.predictNotSure}
                </button>
              </div>
              <div className="row">
                <button type="button" className="primary" onClick={() => void triggerRun(false)}>{TEXT.labels.runButton}</button>
                <button type="button" onClick={() => void triggerRun(true)}>{TEXT.labels.skipRunButton}</button>
              </div>
            </section>
          </>
        )}

        {tab === 'run' && (
          <>
            <div className="col-mid">{renderViewportCard(true)}</div>

            <section className="card col-right" aria-label="Simulation results">
              {renderStatusBanners()}
              {!runOutput && !running && (
                <button type="button" className="primary" onClick={() => void triggerRun(true)}>
                  {TEXT.labels.runButton}
                </button>
              )}
              {running && <p className="muted">Running 3D Rapier physics…</p>}
              {runOutput && !runOutput.ok && runOutput.issues.map((iss, i) => (
                <div key={i} className="banner fail">{formatIssue(iss)}</div>
              ))}
              {runOutput?.ok && (
                <div>
                  {runOutput.ghost && (
                    <div className="row" style={{ marginBottom: '0.5rem' }}>
                      <label>
                        <input
                          type="checkbox"
                          checked={showGhost}
                          onChange={(e) => setShowGhost(e.target.checked)}
                          style={{ minHeight: 'auto' }}
                        />{' '}
                        {TEXT.labels.showGhost}
                      </label>
                    </div>
                  )}

                  {showGhost && ghostMeta && (
                    <div className="banner ghost">
                      <strong>{ghostMeta.title}</strong><br />
                      {ghostMeta.explain}<br />
                      <span className="muted">{TEXT.labels.ghostBanner}</span>
                    </div>
                  )}

                  {atEnd && (
                    <div>
                      <div className={`banner ${runOutput.result.passed ? 'ok' : 'fail'}`}>
                        <strong>{TEXT.labels.trueResultBanner}:</strong>{' '}
                        {TEXT.outcomes[runOutput.result.outcome]}
                      </div>

                      {!groupMode && !predictionSkipped && (
                        <div className="card" style={{ marginBottom: '0.6rem' }}>
                          <strong>{TEXT.labels.soloPredictionTitle}</strong>
                          <div>
                            {predictOutcome
                              ? TEXT.labels.soloGuessed(
                                  TEXT.outcomes[predictOutcome as keyof typeof TEXT.outcomes] || predictOutcome,
                                  predictSure ? TEXT.labels.predictSure : TEXT.labels.predictNotSure,
                                )
                              : TEXT.labels.soloNoOutcome}
                          </div>
                          <div>{TEXT.labels.soloActual(TEXT.outcomes[runOutput.result.outcome])}</div>
                          <div>
                            {guesses[0]
                              ? TEXT.labels.soloPinError(
                                  Math.hypot(guesses[0].x - runOutput.result.stop.x, guesses[0].y - runOutput.result.stop.y),
                                )
                              : TEXT.labels.soloNoPin}
                          </div>
                        </div>
                      )}

                      {runOutput.result.cause && (
                        <div className="banner warn">
                          <div><strong>{TEXT.labels.whatHappened}:</strong> {formatCause(runOutput.result.cause)}</div>
                          <div style={{ marginTop: '0.5rem' }}>
                            <button
                              type="button"
                              className="primary"
                              onClick={() => {
                                const cause = runOutput.result.cause;
                                const fix = cause?.fix;
                                if (cause?.code === 'BATTERY_TOO_WEAK' || (fix === 'robot' && isWired(scene.robot))) {
                                  setTab('wiring');
                                } else {
                                  setTab(fix === 'robot' ? 'rules' : (fix || 'rules') as TabId);
                                }
                              }}
                            >
                              {TEXT.labels.fixButton(runOutput.result.cause.fix)}
                            </button>
                          </div>
                        </div>
                      )}

                      {rankedGroup.length > 0 && (
                        <div className="card" style={{ marginBottom: '0.6rem' }}>
                          <strong>{TEXT.labels.groupResultsTitle}</strong>
                          <ul>
                            {rankedGroup.map((r) => (
                              <li key={r.playerIndex}>
                                {TEXT.labels.groupPlayerName(r.playerIndex + 1)}: {TEXT.labels.distanceAway(r.errorM)}{' '}
                                {r.isClosest && <strong>({TEXT.labels.closestGuess})</strong>}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {depth === 'pro' && (
                        <div className="mono muted">
                          {TEXT.labels.fingerprints}: scene={runOutput.fingerprints.scene.slice(0, 12)}… · run={runOutput.fingerprints.run.slice(0, 12)}…
                        </div>
                      )}
                    </div>
                  )}

                  <ProgramPanel
                    rules={scene.rules}
                    activeRule={currentFrame?.rule ?? null}
                  />
                </div>
              )}
            </section>
          </>
        )}

        {tab === 'checks' && (
          <div className="checks-grid">
            <section className="card" aria-label="Slippery check">
              <strong>{TEXT.realityChecks.slippery.title}</strong>
              <p className="muted">{TEXT.realityChecks.slippery.safety}</p>
              <div className="row">
                <label>{TEXT.realityChecks.slippery.heightLabel}</label>
                <input type="number" min={1} value={slipH} onChange={(e) => setSlipH(Number(e.target.value))} style={{ width: 85 }} />
              </div>
              <div className="row">
                <label>{TEXT.realityChecks.slippery.trialsLabel}</label>
                {slipD.map((d, i) => (
                  <input
                    key={i}
                    type="number"
                    min={1}
                    value={d}
                    style={{ width: 76 }}
                    onChange={(e) => {
                      const next: [number, number, number] = [...slipD] as [number, number, number];
                      next[i] = Number(e.target.value);
                      setSlipD(next);
                    }}
                  />
                ))}
              </div>
              {slipResult && <p><strong>{TEXT.realityChecks.slippery.medianLabel(slipResult.medianGrip)}</strong></p>}
              <p className="muted">{TEXT.realityChecks.slippery.honestNote}</p>
              <div className="row">
                <button
                  type="button"
                  className="primary"
                  disabled={!slipResult}
                  onClick={() => {
                    if (!slipResult) return;
                    commitScene(applyMeasuredSurface(scene, slipResult.medianGrip));
                  }}
                >
                  {TEXT.labels.applyMyFloor}
                </button>
                <button type="button" onClick={() => commitScene(clearMeasuredSurface(scene))}>
                  {TEXT.labels.clearMyFloor}
                </button>
              </div>
            </section>

            <section className="card" aria-label="Fit check">
              <strong>{TEXT.realityChecks.fit.title}</strong>
              <p className="muted">{TEXT.realityChecks.fit.safety}</p>
              <div className="row">
                <label>{TEXT.realityChecks.fit.gapLabel}</label>
                <input type="number" min={1} value={fitGapCm} onChange={(e) => setFitGapCm(Number(e.target.value))} style={{ width: 90 }} />
              </div>
              <p>{TEXT.realityChecks.fit.robotWidthLabel(robotWidthM)}</p>
              {fitResult && (
                <p>
                  <strong>
                    {fitResult.fits
                      ? TEXT.realityChecks.fit.verdictFit(fitResult.marginCm)
                      : TEXT.realityChecks.fit.verdictNoFit(-fitResult.marginCm)}
                  </strong>
                </p>
              )}
              <button
                type="button"
                className="primary"
                disabled={!fitResult}
                onClick={() => commitScene(applyMeasuredGap(scene, fitGapCm))}
              >
                {TEXT.labels.applyMeasuredGap}
              </button>
            </section>

            <section className="card" aria-label="Tip check">
              <strong>{TEXT.realityChecks.tip.title}</strong>
              <p className="muted">{TEXT.realityChecks.tip.safety}</p>
              <div className="row">
                <label>{TEXT.realityChecks.tip.massLabel}</label>
                <input type="number" step="0.5" min={LIMITS.load.mass.min} max={LIMITS.load.mass.max} value={tipMassKg} onChange={(e) => setTipMassKg(Number(e.target.value))} style={{ width: 80 }} />
                <label>{TEXT.realityChecks.tip.heightLabel}</label>
                <input type="number" step="5" min={LIMITS.load.height.min * 100} max={LIMITS.load.height.max * 100} value={tipHeightCm} onChange={(e) => setTipHeightCm(Number(e.target.value))} style={{ width: 80 }} />
                <label>{TEXT.realityChecks.tip.baseLabel}</label>
                <input type="number" step="5" min={LIMITS.load.base.min * 100} max={LIMITS.load.base.max * 100} value={tipBaseCm} onChange={(e) => setTipBaseCm(Number(e.target.value))} style={{ width: 80 }} />
              </div>
              {check.robot && (
                <p>{TEXT.realityChecks.tip.tiltNote(check.robot.balanceHeight, check.robot.maxBrake, check.robot.tipLimits.braking)}</p>
              )}
              <button
                type="button"
                className="primary"
                onClick={() => commitScene(applyMeasuredLoad(scene, { massKg: tipMassKg, heightCm: tipHeightCm, baseCm: tipBaseCm }))}
              >
                {TEXT.labels.applyMeasuredLoad}
              </button>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
