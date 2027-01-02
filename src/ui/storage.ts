// Local profile storage (rfapp-*) and compact #scene= URL hash sharing.

import { openSceneText, validateScene } from '../engine/index';
import { isWired } from '../engine/types';
import type { Catalogue, Robot, Scene } from '../engine/types';

const PROFILES_KEY = 'rfapp-profiles-v1';
const SCENES_KEY = 'rfapp-scenes-v1';
const MAX_SAVED_PER_PROFILE = 20;
const BUILDS_KEY = 'rfapp-builds-v1';
const VIEW_KEY = 'rfapp-build-view-v1';

export interface LocalProfile {
  id: string;
  name: string;
}

export interface SavedCreation {
  id: string;
  profileId: string;
  title: string;
  savedAt: string;
  scene: Scene;
}

export function loadProfiles(): LocalProfile[] {
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore storage errors
  }
  return [{ id: 'default', name: 'Home' }];
}

export function saveProfiles(profiles: LocalProfile[]): void {
  try {
    localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
  } catch {
    // ignore quota errors
  }
}

export function loadSavedCreations(profileId: string, catalogue?: Catalogue): SavedCreation[] {
  try {
    const raw = localStorage.getItem(SCENES_KEY);
    if (!raw) return [];
    const all = JSON.parse(raw) as SavedCreation[];
    if (!Array.isArray(all)) return [];
    const mine = all.filter((c) => c && c.profileId === profileId && c.scene);
    if (!catalogue) return mine;
    return mine.reduce<SavedCreation[]>((acc, c) => {
      const checked = openSceneText(JSON.stringify(c.scene), catalogue);
      if (checked.ok && checked.scene) acc.push({ ...c, scene: checked.scene });
      return acc;
    }, []);
  } catch {
    return [];
  }
}

export function saveCreation(profileId: string, title: string, scene: Scene): SavedCreation[] {
  const all = (() => {
    try {
      const raw = localStorage.getItem(SCENES_KEY);
      return raw ? (JSON.parse(raw) as SavedCreation[]) : [];
    } catch {
      return [];
    }
  })();

  const entry: SavedCreation = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    profileId,
    title: title.trim() || 'My Robot Place',
    savedAt: new Date().toISOString(),
    scene: structuredClone(scene),
  };

  const others = all.filter((c) => c.profileId !== profileId);
  const mine = [entry, ...all.filter((c) => c.profileId === profileId)].slice(0, MAX_SAVED_PER_PROFILE);
  try {
    localStorage.setItem(SCENES_KEY, JSON.stringify([...mine, ...others]));
  } catch {
    // ignore quota errors
  }
  return mine;
}

export function encodeSceneHash(scene: Scene, mode: 'run' | 'challenge' = 'run'): string {
  const copy = structuredClone(scene);
  copy.mode = mode;
  if (mode === 'challenge') copy.rules = [];
  const json = JSON.stringify(copy);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `#scene=${b64}`;
}

export function decodeSceneHash(hash: string, catalogue: Catalogue): { ok: boolean; scene: Scene | null; error?: string } {
  if (!hash || !hash.startsWith('#scene=')) return { ok: false, scene: null };
  try {
    const b64 = hash.slice('#scene='.length).replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
    const bin = atob(b64 + pad);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const text = new TextDecoder().decode(bytes);
    const res = openSceneText(text, catalogue);
    return res.ok && res.scene ? { ok: true, scene: res.scene } : { ok: false, scene: null, error: 'Invalid shared scene.' };
  } catch {
    return { ok: false, scene: null, error: 'Could not decode shared link.' };
  }
}

/** A robot the user saved under "My parts". */
export interface SavedBuild { id: string; profileId: string; title: string; robot: Robot }

function readBuilds(): SavedBuild[] {
  try {
    const all = JSON.parse(localStorage.getItem(BUILDS_KEY) ?? '[]');
    return Array.isArray(all) ? all.filter((b) => b && typeof b === 'object' && b.robot) : [];
  } catch {
    return [];
  }
}

function writeBuilds(builds: SavedBuild[]): void {
  try {
    localStorage.setItem(BUILDS_KEY, JSON.stringify(builds));
  } catch {
    // ignore quota errors
  }
}

/** The saved robots of one profile that this version of the app can still open. `base` is any valid scene. */
export function loadBuilds(profileId: string, catalogue: Catalogue, base: Scene): SavedBuild[] {
  return readBuilds().filter((b) => {
    if (b.profileId !== profileId) return false;
    try {
      return validateScene({ ...base, v: isWired(b.robot) ? 2 : 1, robot: b.robot }, catalogue).ok;
    } catch {
      return false;
    }
  });
}

export function saveBuild(profileId: string, title: string, robot: Robot): void {
  const all = readBuilds();
  const entry = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`, profileId, title, robot: structuredClone(robot) };
  const mine = [entry, ...all.filter((b) => b.profileId === profileId)].slice(0, MAX_SAVED_PER_PROFILE);
  writeBuilds([...mine, ...all.filter((b) => b.profileId !== profileId)]);
}

export function deleteBuild(id: string): void {
  writeBuilds(readBuilds().filter((b) => b.id !== id));
}

/** How the Build screen's 3D view looks. Not part of a scene. */
export interface ViewSettings { background: 'sky' | 'white' | 'dark'; shadows: boolean; labels: boolean }
export const DEFAULT_VIEW: ViewSettings = { background: 'sky', shadows: true, labels: false };

export function loadViewSettings(): ViewSettings {
  try {
    const saved = JSON.parse(localStorage.getItem(VIEW_KEY) ?? 'null');
    return {
      background: ['sky', 'white', 'dark'].includes(saved?.background) ? saved.background : DEFAULT_VIEW.background,
      shadows: saved?.shadows !== false,
      labels: saved?.labels === true,
    };
  } catch {
    return DEFAULT_VIEW;
  }
}

export function saveViewSettings(settings: ViewSettings): void {
  try {
    localStorage.setItem(VIEW_KEY, JSON.stringify(settings));
  } catch {
    // ignore quota errors
  }
}

// --- preview results, for "Learn" and the success rate ---

const RUNS_KEY = 'rfapp-runs-v1';
const MAX_RUNS_PER_PROFILE = 200;

/** One try. `place` names the room it was in, `rules` the rules used. */
export interface PreviewRun { profileId: string; place: string; rules: string; passed: boolean }

function readRuns(): PreviewRun[] {
  try {
    const all = JSON.parse(localStorage.getItem(RUNS_KEY) ?? '[]');
    return Array.isArray(all) ? all : [];
  } catch {
    return [];
  }
}

export const loadRuns = (profileId: string, place: string): PreviewRun[] =>
  readRuns().filter((r) => r.profileId === profileId && r.place === place);

export function saveRun(run: PreviewRun): void {
  const all = readRuns();
  const mine = [...all.filter((r) => r.profileId === run.profileId), run].slice(-MAX_RUNS_PER_PROFILE);
  try {
    localStorage.setItem(RUNS_KEY, JSON.stringify([...all.filter((r) => r.profileId !== run.profileId), ...mine]));
  } catch {
    // A full or blocked store only loses the history.
  }
}
