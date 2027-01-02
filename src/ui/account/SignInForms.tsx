import { useState } from 'react';
import type { FormEvent } from 'react';
import { ACCOUNT_RULES } from '../../../shared/contract';
import type { Account } from '../../../shared/contract';
import { api } from '../../api/endpoints';
import { TEXT } from '../../i18n/en';
import { errorText, fields } from './helpers';

const T = TEXT.account;

export function SignInForms({ onSignedIn }: { onSignedIn: (account: Account) => void }) {
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = fields(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      onSignedIn(creating
        ? await api.register({ email: values.login, password: values.password, nickname: values.nickname })
        : await api.login({ login: values.login, password: values.password }));
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit}>
      <p>{creating ? T.createIntro : T.signInIntro}</p>
      {creating && (
        <label>
          {T.nickname}
          <input name="nickname" required maxLength={ACCOUNT_RULES.nicknameMax} autoComplete="nickname" />
        </label>
      )}
      <label>
        {creating ? T.email : T.emailOrName}
        <input name="login" type={creating ? 'email' : 'text'} required maxLength={ACCOUNT_RULES.emailMax} autoComplete="username" />
      </label>
      <label>
        {T.password}
        <input
          name="password"
          type="password"
          required
          minLength={creating ? ACCOUNT_RULES.adultPasswordMin : 1}
          maxLength={ACCOUNT_RULES.passwordMax}
          autoComplete={creating ? 'new-password' : 'current-password'}
        />
      </label>
      {error && <p className="dialog-error" role="alert">{error}</p>}
      <div className="dialog-row">
        <button type="submit" className="primary" disabled={busy}>{creating ? T.create : T.signIn}</button>
        <button type="button" onClick={() => { setCreating(!creating); setError(''); }}>
          {creating ? T.haveAccount : T.newAccount}
        </button>
      </div>
    </form>
  );
}
