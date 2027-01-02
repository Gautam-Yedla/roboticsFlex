// Who is signed in, and keeping their saved items in step. The app works the same with no account or no server.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Account } from '../../../shared/contract';
import { ApiError } from '../../api/client';
import { api } from '../../api/endpoints';
import { copyToAccount, syncLibrary } from '../../api/sync';
import { clearProfile, onLocalChange } from '../storage';
import { forgetAccount, readAccount, readSignOutPending, rememberAccount, setSignOutPending } from './session';

export type SyncState = 'idle' | 'syncing' | 'saved' | 'offline' | 'partial';
/** `switched`: another tab signed in as someone else, so nothing was sent. */
type SyncOutcome = 'complete' | 'incomplete' | 'switched';

const SYNC_DELAY_MS = 500;

export function useAccount() {
  const [account, setAccount] = useState<Account | null>(readAccount);
  const [syncState, setSyncState] = useState<SyncState>('idle');
  /** Goes up each time sync changes what is saved on this device. */
  const [version, setVersion] = useState(0);
  const running = useRef<Promise<SyncOutcome> | null>(null);
  const accountId = account?.id;

  const forget = useCallback(() => {
    forgetAccount();
    setAccount(null);
    setSyncState('idle');
  }, []);

  /** Takes on whoever the shared session cookie now belongs to. */
  const follow = useCallback(async () => {
    try {
      const current = await api.me();
      rememberAccount(current);
      setAccount(current);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) forget();
    }
  }, [forget]);

  /** One sync runs at a time. */
  const sync = useCallback((id: string): Promise<SyncOutcome> => {
    const run = async (): Promise<SyncOutcome> => {
      setSyncState('syncing');
      try {
        const result = await syncLibrary(id);
        if (result.changed) setVersion((n) => n + 1);
        setSyncState(result.rejected ? 'partial' : 'saved');
        return result.rejected ? 'incomplete' : 'complete';
      } catch (error) {
        if (error instanceof ApiError && error.code === 'ACCOUNT_CHANGED') {
          await follow();
          return 'switched';
        }
        if (error instanceof ApiError && error.status === 401) forget();
        else setSyncState('offline');
        return 'incomplete';
      }
    };
    const next = (running.current ?? Promise.resolve()).then(run);
    running.current = next;
    return next;
  }, [forget, follow]);

  // Check that a remembered sign-in still holds, and finish a sign-out that could not reach the server.
  useEffect(() => {
    if (readSignOutPending()) {
      api.logout().then(() => setSignOutPending(false), () => {});
      return;
    }
    if (!readAccount()) return;
    void follow();
  }, [follow]);

  useEffect(() => {
    if (!accountId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void sync(accountId), SYNC_DELAY_MS);
    };
    soon();
    const stop = onLocalChange(soon);
    window.addEventListener('online', soon);
    window.addEventListener('focus', soon);
    return () => {
      clearTimeout(timer);
      stop();
      window.removeEventListener('online', soon);
      window.removeEventListener('focus', soon);
    };
  }, [accountId, sync]);

  const signedIn = useCallback((next: Account) => {
    setSignOutPending(false);
    rememberAccount(next);
    setAccount(next);
  }, []);

  /** Returns how many items the account did not take. Throws if the server cannot be reached. */
  const copyDevice = useCallback(async (from: string) => {
    if (!accountId) return 0;
    const rejected = await copyToAccount(from, accountId);
    await sync(accountId);
    return rejected;
  }, [accountId, sync]);

  const signOut = useCallback(async () => {
    const outcome = accountId ? await sync(accountId) : 'incomplete';
    // The session is now someone else's, who must not be signed out from here.
    if (outcome === 'switched') return;
    // Items are removed from this device only once the account has them all.
    if (accountId && outcome === 'complete') clearProfile(accountId);
    try {
      await api.logout();
    } catch {
      setSignOutPending(true);
    }
    forget();
  }, [accountId, sync, forget]);

  const deleteAccount = useCallback(async (password: string) => {
    if (!accountId) return;
    await api.deleteAccount(accountId, password);
    clearProfile(accountId);
    forget();
  }, [accountId, forget]);

  return { account, syncState, version, signedIn, copyDevice, signOut, deleteAccount };
}

export type AccountSession = ReturnType<typeof useAccount>;
