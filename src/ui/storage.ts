// Local profile storage (rfapp-*) and compact #scene= URL hash sharing.

import { openSceneText, validateScene } from '../engine/index';
import { isWired } from '../engine/types';
import type { Catalogue, Robot, Scene } from '../engine/types';
import { LIBRARY_KINDS, TITLE_MAX } from '../../shared/contract';
import type { BuildData, CreationData, LibraryKind, RunData } from '../../shared/contract';

const PROFILES_KEY = 'rfapp-profiles-v1';
const SCENES_KEY = 'rfapp-scenes-v1';
const MAX_SAVED_PER_PROFILE = 20;
const BUILDS_KEY = 'rfapp-builds-v1';
const VIEW_KEY = 'rfapp-build-view-v1';
const RUNS_KEY = 'rfapp-runs-v1';
const DELETES_KEY = 'rfapp-deletes-v1';
const RENAMES_KEY = 'rfapp-renames-v1';
const SYNC_KEY = 'rfapp-sync-v1';
const MAX_RUNS_PER_PROFILE = 200;

const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

function readList<T>(key: string): T[] {
  try {
    const all = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(all) ? all.filter((item) => item && typeof item === 'object') : [];
  } catch {
    return [];
  }
}

function writeList(key: string, items: unknown[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {
    // A full or blocked store only loses what would have been kept.
  }
}

const changeListeners = new Set<() => void>();
/** Runs after the user saves or deletes something, so it can be sent to their account. */
export function onLocalChange(listener: () => void): () => void {
  changeListeners.add(listener);
  return () => void changeListeners.delete(listener);
}
const changed = () => changeListeners.forEach((listener) => listener());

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
    const mine = readList<SavedCreation>(SCENES_KEY).filter((c) => c.profileId === profileId && c.scene);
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
  const all = readList<SavedCreation>(SCENES_KEY);
  const entry: SavedCreation = {
    id: newId(),
    profileId,
    title: title.trim() || 'My Robot Place',
    savedAt: new Date().toISOString(),
    scene: structuredClone(scene),
  };

  const others = all.filter((c) => c.profileId !== profileId);
  const mine = [entry, ...all.filter((c) => c.profileId === profileId)].slice(0, MAX_SAVED_PER_PROFILE);
  writeList(SCENES_KEY, [...mine, ...others]);
  changed();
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

export function renameCreation(id: string, title: string): void {
  const all = readList<SavedCreation>(SCENES_KEY);
  const found = all.find((c) => c.id === id);
  const name = title.trim().slice(0, TITLE_MAX);
  if (!found || !name || name === found.title) return;
  found.title = name;
  writeList(SCENES_KEY, all);
  const others = readList<PendingRename>(RENAMES_KEY).filter((r) => r.profileId !== found.profileId || r.id !== id);
  writeList(RENAMES_KEY, [...others, { profileId: found.profileId, id, title: name }]);
  changed();
}

/** Removes a saved item here, and notes it so the account removes it too. */
function deleteItem(kind: LibraryKind, key: string, id: string): void {
  const all = readList<Stored>(key);
  const found = all.find((item) => item.id === id);
  if (!found) return;
  writeList(key, all.filter((item) => item.id !== id || item.profileId !== found.profileId));
  writeList(DELETES_KEY, [...readList<PendingDelete>(DELETES_KEY), { profileId: found.profileId, kind, id }]);
  changed();
}

export const deleteCreation = (id: string) => deleteItem('creations', SCENES_KEY, id);
export const deleteBuild = (id: string) => deleteItem('builds', BUILDS_KEY, id);

const readBuilds = () => readList<SavedBuild>(BUILDS_KEY).filter((b) => b.robot);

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
  const entry = { id: newId(), profileId, title, robot: structuredClone(robot) };
  const mine = [entry, ...all.filter((b) => b.profileId === profileId)].slice(0, MAX_SAVED_PER_PROFILE);
  writeList(BUILDS_KEY, [...mine, ...all.filter((b) => b.profileId !== profileId)]);
  changed();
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

/** One try. `place` names the room it was in, `rules` the rules used. */
export interface PreviewRun { id?: string; profileId: string; place: string; rules: string; passed: boolean }

export const loadRuns = (profileId: string, place: string): PreviewRun[] =>
  readList<PreviewRun>(RUNS_KEY).filter((r) => r.profileId === profileId && r.place === place);

export function saveRun(run: PreviewRun): void {
  const all = readList<PreviewRun>(RUNS_KEY);
  const mine = [...all.filter((r) => r.profileId === run.profileId), { ...run, id: newId() }].slice(-MAX_RUNS_PER_PROFILE);
  writeList(RUNS_KEY, [...all.filter((r) => r.profileId !== run.profileId), ...mine]);
  changed();
}

// --- keeping a profile in step with its account ---

interface Stored { id?: string; profileId: string }
export interface PendingDelete { profileId: string; kind: LibraryKind; id: string }
export interface PendingRename { profileId: string; id: string; title: string }
export interface SyncItem { id: string; data: CreationData | BuildData | RunData }

const STORES: Record<LibraryKind, { key: string; max: number; data: (item: any) => SyncItem['data'] }> = {
  creations: {
    key: SCENES_KEY,
    max: MAX_SAVED_PER_PROFILE,
    data: (c: SavedCreation) => ({ title: c.title.slice(0, TITLE_MAX), savedAt: c.savedAt, scene: c.scene }),
  },
  builds: { key: BUILDS_KEY, max: MAX_SAVED_PER_PROFILE, data: (b: SavedBuild) => ({ title: b.title.slice(0, TITLE_MAX), robot: b.robot }) },
  runs: { key: RUNS_KEY, max: MAX_RUNS_PER_PROFILE, data: (r: PreviewRun) => ({ place: r.place, rules: r.rules, passed: r.passed }) },
};

/** Newest first, except run history, which is kept oldest first. Ids start with their time. */
function trimmed<T extends Stored>(kind: LibraryKind, items: T[]): T[] {
  const newest = [...items].sort((a, b) => String(b.id).localeCompare(String(a.id))).slice(0, STORES[kind].max);
  return kind === 'runs' ? newest.reverse() : newest;
}

export function exportItems(kind: LibraryKind, profileId: string): SyncItem[] {
  const { key, data } = STORES[kind];
  const all = readList<Stored>(key);
  // Run history saved by an older version has no ids.
  if (all.some((item) => !item.id)) {
    all.forEach((item) => { item.id ??= newId(); });
    writeList(key, all);
  }
  return all.filter((item) => item.profileId === profileId).map((item) => ({ id: item.id!, data: data(item) }));
}

/** Takes what the account sent: new items, newer names and deletions. Returns true if anything changed. */
export function applyRemote(kind: LibraryKind, profileId: string, incoming: SyncItem[], removed: Set<string>): boolean {
  const { key } = STORES[kind];
  const all = readList<Stored>(key);
  const mine = all.filter((item) => item.profileId === profileId);
  const merged = new Map(mine.map((item) => [item.id!, item]));
  for (const item of incoming) merged.set(item.id, { ...merged.get(item.id), ...item.data, id: item.id, profileId });
  removed.forEach((id) => merged.delete(id));
  const next = trimmed(kind, [...merged.values()]);
  // Only a saved item's name can change, so ids and names are all there is to compare.
  const summary = (items: (Stored & { title?: string })[]) => JSON.stringify(items.map((item) => [item.id, item.title]).sort());
  if (summary(next) === summary(mine)) return false;
  writeList(key, [...all.filter((item) => item.profileId !== profileId), ...next]);
  return true;
}

/** How far this device has got with an account: the last change seen, and the items already sent. */
export interface SyncState { cursor: number; synced: string[] }
interface StoredSyncState extends SyncState { profileId: string }

export function readSyncState(profileId: string): SyncState {
  const found = readList<StoredSyncState>(SYNC_KEY).find((s) => s.profileId === profileId);
  return { cursor: found?.cursor ?? 0, synced: found?.synced ?? [] };
}

export function writeSyncState(profileId: string, state: SyncState): void {
  writeList(SYNC_KEY, [...readList<StoredSyncState>(SYNC_KEY).filter((s) => s.profileId !== profileId), { ...state, profileId }]);
}

export const pendingRenames = (profileId: string): PendingRename[] =>
  readList<PendingRename>(RENAMES_KEY).filter((r) => r.profileId === profileId);

/** A name changed again while it was being sent stays in the queue. */
export function forgetRename(done: PendingRename): void {
  writeList(RENAMES_KEY, readList<PendingRename>(RENAMES_KEY)
    .filter((r) => r.profileId !== done.profileId || r.id !== done.id || r.title !== done.title));
}

export const pendingDeletes = (profileId: string): PendingDelete[] =>
  readList<PendingDelete>(DELETES_KEY).filter((d) => d.profileId === profileId);

export function forgetDelete(done: PendingDelete): void {
  writeList(DELETES_KEY, readList<PendingDelete>(DELETES_KEY).filter((d) => d.profileId !== done.profileId || d.id !== done.id));
}

export const hasSavedItems = (profileId: string): boolean =>
  LIBRARY_KINDS.some((kind) => readList<Stored>(STORES[kind].key).some((item) => item.profileId === profileId));

/** Removes an account's items from this device. The account keeps its own copy. */
export function clearProfile(profileId: string): void {
  // The sync position goes too, or the next sign-in would skip everything already seen.
  for (const key of [SCENES_KEY, BUILDS_KEY, RUNS_KEY, DELETES_KEY, RENAMES_KEY, SYNC_KEY]) {
    writeList(key, readList<Stored>(key).filter((item) => item.profileId !== profileId));
  }
}
