// What this device remembers about the sign-in. The session itself is a cookie that scripts cannot read.

import type { Account } from '../../../shared/contract';

const ACCOUNT_KEY = 'rfapp-account-v1';
const SIGN_OUT_KEY = 'rfapp-sign-out-v1';

export function readAccount(): Account | null {
  try {
    const saved = JSON.parse(localStorage.getItem(ACCOUNT_KEY) ?? 'null');
    return saved && typeof saved.id === 'string' ? saved : null;
  } catch {
    return null;
  }
}

function store(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Without storage the sign-in is simply not remembered.
  }
}

export const rememberAccount = (account: Account) => store(ACCOUNT_KEY, JSON.stringify(account));
export const forgetAccount = () => store(ACCOUNT_KEY, null);
export const setSignOutPending = (pending: boolean) => store(SIGN_OUT_KEY, pending ? '1' : null);

export function readSignOutPending(): boolean {
  try {
    return localStorage.getItem(SIGN_OUT_KEY) === '1';
  } catch {
    return false;
  }
}
