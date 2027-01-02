// @vitest-environment node
// The app's own sync code against the real server, with two devices taking turns.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { api } from '../../src/api/endpoints';
import { copyToAccount, syncLibrary } from '../../src/api/sync';
import { catalogue } from '../../src/parts/catalogue';
import { starters } from '../../src/parts/places';
import {
  clearProfile, deleteBuild, deleteCreation, loadBuilds, loadRuns, loadSavedCreations, renameCreation,
  saveBuild, saveCreation, saveRun,
} from '../../src/ui/storage';
import { buildApp } from '../src/app';
import { defaultConfig } from '../src/config';

type App = Awaited<ReturnType<typeof buildApp>>;
let app: App;
let cookie = '';
let online = true;

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

let first = memoryStorage();
let second = memoryStorage();
const use = (device: ReturnType<typeof memoryStorage>) => vi.stubGlobal('localStorage', device);

beforeEach(async () => {
  app = await buildApp({ ...defaultConfig, databasePath: ':memory:', log: false, rateLimit: { general: 5000, sensitive: 100 } });
  cookie = '';
  online = true;
  first = memoryStorage();
  second = memoryStorage();
  vi.stubGlobal('fetch', async (url: string, init: { method: 'GET'; headers?: object; body?: string }) => {
    if (!online) throw new TypeError('offline');
    const reply = await app.inject({ method: init.method, url, headers: { ...init.headers, cookie }, payload: init.body });
    const session = reply.cookies.find((c) => c.name === 'rf_session');
    if (session) cookie = `${session.name}=${session.value}`;
    return new Response(reply.statusCode === 204 ? null : reply.body, { status: reply.statusCode });
  });
});

afterEach(async () => {
  vi.unstubAllGlobals();
  await app.close();
});

const titles = (id: string) => loadSavedCreations(id, catalogue).map((c) => c.title);

/** What the account holds of one kind, without deleted markers. */
const stored = async (as: string, kind: string) =>
  (await api.changes(as, 0)).items.filter((item) => item.kind === kind && !item.deleted);

describe('sync between two devices', () => {
  it('carries saved places, robots and history across, once each, and passes deletions on', async () => {
    const { id } = await api.register({ email: 'a@example.com', password: 'long-password', nickname: 'A' });

    use(first);
    saveCreation(id, 'From the first', starters.kitchen);
    saveBuild(id, 'My robot', starters.kitchen.robot);
    saveRun({ profileId: id, place: 'kitchen', rules: '[]', passed: true });
    await syncLibrary(id);
    await syncLibrary(id);

    use(second);
    expect((await syncLibrary(id)).changed).toBe(true);
    expect(titles(id)).toEqual(['From the first']);
    expect(loadRuns(id, 'kitchen')).toHaveLength(1);
    const [build] = loadBuilds(id, catalogue, starters.kitchen);
    expect(build.title).toBe('My robot');
    expect((await syncLibrary(id)).changed).toBe(false);
    deleteBuild(build.id);
    await syncLibrary(id);

    use(first);
    await syncLibrary(id);
    expect(loadBuilds(id, catalogue, starters.kitchen)).toEqual([]);
    expect(await stored(id, 'creations')).toHaveLength(1);
    expect(await stored(id, 'runs')).toHaveLength(1);
  });

  it('keeps work while offline and sends it later', async () => {
    const { id } = await api.register({ email: 'b@example.com', password: 'long-password', nickname: 'B' });
    use(first);
    online = false;
    saveCreation(id, 'Made offline', starters.library);
    await expect(syncLibrary(id)).rejects.toMatchObject({ status: 0 });
    expect(titles(id)).toEqual(['Made offline']);
    online = true;
    await syncLibrary(id);
    expect(await stored(id, 'creations')).toHaveLength(1);
  });

  it('sends nothing when another tab has signed in as someone else', async () => {
    const parent = await api.register({ email: 'p@example.com', password: 'long-password', nickname: 'P' });
    use(first);
    saveCreation(parent.id, 'Parent only', starters.kitchen);
    // The shared cookie now belongs to a second account.
    const other = await api.register({ email: 'q@example.com', password: 'long-password', nickname: 'Q' });
    await expect(syncLibrary(parent.id)).rejects.toMatchObject({ code: 'ACCOUNT_CHANGED' });
    expect(await stored(other.id, 'creations')).toEqual([]);
    expect(titles(parent.id)).toEqual(['Parent only']);
  });

  it('passes a new name and a deletion of a saved place to the other device', async () => {
    const { id } = await api.register({ email: 'r@example.com', password: 'long-password', nickname: 'R' });
    use(first);
    saveCreation(id, 'Old name', starters.kitchen);
    await syncLibrary(id);
    use(second);
    await syncLibrary(id);
    renameCreation(loadSavedCreations(id, catalogue)[0]!.id, 'New name');
    await syncLibrary(id);
    use(first);
    expect((await syncLibrary(id)).changed).toBe(true);
    expect(titles(id)).toEqual(['New name']);
    deleteCreation(loadSavedCreations(id, catalogue)[0]!.id);
    await syncLibrary(id);
    use(second);
    await syncLibrary(id);
    expect(titles(id)).toEqual([]);
  });

  it('copies every device item, even ones older than what the device list can show', async () => {
    const { id } = await api.register({ email: 't@example.com', password: 'long-password', nickname: 'T' });
    use(first);
    for (let i = 0; i < 3; i++) saveCreation('default', `Old ${i}`, starters.kitchen);
    await new Promise((resolve) => setTimeout(resolve, 5));
    for (let i = 0; i < 20; i++) saveCreation(id, `New ${i}`, starters.kitchen);
    await syncLibrary(id);
    expect(await copyToAccount('default', id)).toBe(0);
    expect(await stored(id, 'creations')).toHaveLength(23);
    await syncLibrary(id);
    expect(titles(id)).toHaveLength(20);
  });

  it('carries on where it stopped when a sync is cut off', async () => {
    const { id } = await api.register({ email: 'u@example.com', password: 'long-password', nickname: 'U' });
    use(first);
    for (let i = 0; i < 4; i++) saveRun({ profileId: id, place: 'kitchen', rules: '[]', passed: true });
    const send = api.putItem;
    let sent = 0;
    const calls = vi.spyOn(api, 'putItem').mockImplementation((...args) => {
      if (++sent === 3) online = false;
      return send(...args);
    });
    await expect(syncLibrary(id)).rejects.toMatchObject({ status: 0 });
    online = true;
    calls.mockClear();
    await syncLibrary(id);
    expect(calls).toHaveBeenCalledTimes(2);
    calls.mockRestore();
    expect(await stored(id, 'runs')).toHaveLength(4);
  });

  it('sends only what is new, and brings everything back after signing in again', async () => {
    const { id } = await api.register({ email: 's@example.com', password: 'long-password', nickname: 'S' });
    use(first);
    for (let i = 0; i < 60; i++) saveRun({ profileId: id, place: 'kitchen', rules: '[]', passed: true });
    await syncLibrary(id);
    const calls = vi.spyOn(api, 'putItem');
    await syncLibrary(id);
    expect(calls).not.toHaveBeenCalled();
    calls.mockRestore();
    clearProfile(id);
    await syncLibrary(id);
    expect(loadRuns(id, 'kitchen')).toHaveLength(60);
  });

  it('copies work done before signing in, and clears only the account from the device', async () => {
    const { id } = await api.register({ email: 'c@example.com', password: 'long-password', nickname: 'C' });
    use(first);
    saveCreation('default', 'Before signing in', starters.kitchen);
    await syncLibrary(id);
    expect(await stored(id, 'creations')).toEqual([]);
    expect(await copyToAccount('default', id)).toBe(0);
    await syncLibrary(id);
    expect(await stored(id, 'creations')).toHaveLength(1);
    clearProfile(id);
    expect(titles(id)).toEqual([]);
    expect(titles('default')).toEqual(['Before signing in']);
  });
});
