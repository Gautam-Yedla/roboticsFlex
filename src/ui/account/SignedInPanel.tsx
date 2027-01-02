import { useState } from 'react';
import type { FormEvent } from 'react';
import type { Account } from '../../../shared/contract';
import { api } from '../../api/endpoints';
import { TEXT } from '../../i18n/en';
import { hasSavedItems } from '../storage';
import { ChildrenPanel } from './ChildrenPanel';
import { downloadJson, errorText, fields } from './helpers';
import type { AccountSession } from './useAccount';

const T = TEXT.account;

interface Props { session: AccountSession; account: Account; localProfileId: string }

export function SignedInPanel({ session, account, localProfileId }: Props) {
  const [error, setError] = useState('');
  const [copy, setCopy] = useState<'ready' | 'copying' | 'copied'>('ready');
  const adult = account.role === 'adult';

  const attempt = async (work: () => Promise<unknown>) => {
    setError('');
    try {
      await work();
    } catch (failure) {
      setError(errorText(failure));
    }
  };

  const copyDevice = () => attempt(async () => {
    setCopy('copying');
    let done = false;
    try {
      const rejected = await session.copyDevice(localProfileId);
      done = rejected === 0;
      if (!done) setError(T.copyRejected(rejected));
    } finally {
      setCopy(done ? 'copied' : 'ready');
    }
  });

  const remove = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const { password } = fields(event.currentTarget);
    if (window.confirm(T.confirmDelete)) void attempt(() => session.deleteAccount(password));
  };

  return (
    <>
      <section>
        <p><strong>{account.nickname}</strong> · {account.login}</p>
        <p role="status">{T.sync[session.syncState]}</p>
        <div className="dialog-row">
          <button type="button" className="primary" onClick={() => void session.signOut()}>{T.signOut}</button>
          <button type="button" onClick={() => void attempt(async () => downloadJson(T.exportName, await api.exportData(account.id)))}>
            {T.download}
          </button>
          {hasSavedItems(localProfileId) && (
            <button type="button" disabled={copy !== 'ready'} onClick={() => void copyDevice()}>
              {copy === 'copied' ? T.copied : copy === 'copying' ? T.copying : T.copyDevice}
            </button>
          )}
        </div>
        {error && <p className="dialog-error" role="alert">{error}</p>}
      </section>
      {adult && <ChildrenPanel key={account.id} accountId={account.id} />}
      {adult && (
        <section>
          <h3>{T.deleteTitle}</h3>
          <p>{T.deleteNote}</p>
          <form onSubmit={remove}>
            <label>
              {T.password}
              <input name="password" type="password" required autoComplete="current-password" />
            </label>
            <button type="submit">{T.deleteAccount}</button>
          </form>
        </section>
      )}
    </>
  );
}
