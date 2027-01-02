// Brings this device and the account up to date with each other. Only what is new travels: items not yet
// sent from here, and changes made in the account since the last one seen. Running it twice changes nothing.

import { LIBRARY_KINDS } from '../../shared/contract';
import type { ChangesPage, LibraryKind } from '../../shared/contract';
import {
  applyRemote, exportItems, forgetDelete, forgetRename, pendingDeletes, pendingRenames, readSyncState, writeSyncState,
} from '../ui/storage';
import type { SyncItem } from '../ui/storage';
import { ApiError } from './client';
import { api } from './endpoints';

export interface SyncResult {
  /** This device's saved items changed. */
  changed: boolean;
  /** Items the server would not accept. They stay on this device. */
  rejected: number;
}

const hasStatus = (error: unknown, ...statuses: number[]) => error instanceof ApiError && statuses.includes(error.status);
const keyOf = (kind: LibraryKind, id: string) => `${kind}/${id}`;

/** Sends one item. Returns false if the server will never accept it. A deleted id (410) is passed on. */
async function put(accountId: string, kind: LibraryKind, item: SyncItem): Promise<boolean> {
  try {
    await api.putItem(accountId, kind, item.id, item.data);
    return true;
  } catch (error) {
    if (hasStatus(error, 400, 413, 422)) return false;
    throw error;
  }
}

/**
 * Sends another profile's items, such as work done before signing in, straight to the account. The
 * device list is short, so merging them into it first could drop older ones before they were sent.
 * Returns how many the account did not take; sync then brings the newest back to this device.
 */
export async function copyToAccount(from: string, accountId: string): Promise<number> {
  let rejected = 0;
  for (const kind of LIBRARY_KINDS) {
    for (const item of exportItems(kind, from)) {
      try {
        if (!(await put(accountId, kind, item))) rejected += 1;
      } catch (error) {
        // It was deleted from the account earlier, and stays deleted.
        if (!hasStatus(error, 410)) throw error;
      }
    }
  }
  return rejected;
}

/** `save` records progress, so a sync cut off part way does not start again. */
async function send(accountId: string, synced: Set<string>, result: SyncResult, save: () => void): Promise<void> {
  for (const kind of LIBRARY_KINDS) {
    for (const item of exportItems(kind, accountId)) {
      if (synced.has(keyOf(kind, item.id))) continue;
      try {
        if (await put(accountId, kind, item)) {
          synced.add(keyOf(kind, item.id));
          save();
        } else result.rejected += 1;
      } catch (error) {
        // 410: it was deleted from the account, so it goes from here too.
        if (!hasStatus(error, 410)) throw error;
        result.changed = applyRemote(kind, accountId, [], new Set([item.id])) || result.changed;
      }
    }
  }
  for (const pending of pendingRenames(accountId)) {
    try {
      await api.renameCreation(accountId, pending.id, pending.title);
    } catch (error) {
      if (!hasStatus(error, 404)) throw error;
    }
    forgetRename(pending);
  }
  for (const pending of pendingDeletes(accountId)) {
    await api.deleteItem(accountId, pending.kind, pending.id);
    forgetDelete(pending);
  }
}

function apply(accountId: string, page: ChangesPage, synced: Set<string>): boolean {
  let changed = false;
  for (const kind of LIBRARY_KINDS) {
    const items = page.items.filter((item) => item.kind === kind);
    if (items.length === 0) continue;
    const live = items.filter((item) => !item.deleted) as unknown as SyncItem[];
    const removed = new Set(items.filter((item) => item.deleted).map((item) => item.id));
    live.forEach((item) => synced.add(keyOf(kind, item.id)));
    changed = applyRemote(kind, accountId, live, removed) || changed;
  }
  return changed;
}

export async function syncLibrary(accountId: string): Promise<SyncResult> {
  const result: SyncResult = { changed: false, rejected: 0 };
  const state = readSyncState(accountId);
  const synced = new Set(state.synced);
  let { cursor } = state;
  // Called only after a step succeeds, never on failure: by then the profile may have been cleared.
  const save = () => writeSyncState(accountId, { cursor, synced: [...synced] });
  await send(accountId, synced, result, save);

  for (let more = true; more;) {
    const page = await api.changes(accountId, cursor);
    result.changed = apply(accountId, page, synced) || result.changed;
    ({ cursor, more } = page);
    save();
  }

  // Only items still on this device need remembering.
  const here = LIBRARY_KINDS.flatMap((kind) => exportItems(kind, accountId).map((item) => keyOf(kind, item.id)));
  writeSyncState(accountId, { cursor, synced: here.filter((key) => synced.has(key)) });
  return result;
}
