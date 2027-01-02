import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ACCOUNT_RULES } from '../../../shared/contract';
import type { ChildAccount } from '../../../shared/contract';
import { api } from '../../api/endpoints';
import { TEXT } from '../../i18n/en';
import { errorText, fields } from './helpers';

const T = TEXT.account;

export function ChildrenPanel({ accountId }: { accountId: string }) {
  const [children, setChildren] = useState<ChildAccount[]>([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const attempt = async (work: () => Promise<string | void>) => {
    setError('');
    setMessage('');
    try {
      setMessage((await work()) ?? '');
      setChildren(await api.children(accountId));
    } catch (failure) {
      setError(errorText(failure));
    }
  };

  useEffect(() => {
    void attempt(async () => {});
  }, []);

  const add = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = fields(form);
    void attempt(async () => {
      await api.addChild(accountId, { login: values.login.toLowerCase(), password: values.password, nickname: values.nickname, consent: values.consent === 'on' });
      form.reset();
      return T.childAdded;
    });
  };

  const newPassword = (child: ChildAccount) => {
    const password = window.prompt(T.askPassword(child.nickname, ACCOUNT_RULES.childPasswordMin));
    if (!password) return;
    void attempt(async () => {
      await api.setChildPassword(accountId, child.id, password);
      return T.passwordChanged;
    });
  };

  const remove = (child: ChildAccount) => {
    if (window.confirm(T.confirmRemoveChild(child.nickname))) void attempt(() => api.removeChild(accountId, child.id));
  };

  return (
    <section>
      <h3>{T.children}</h3>
      {children.length === 0 && <p>{T.noChildren}</p>}
      <ul className="dialog-list">
        {children.map((child) => (
          <li key={child.id}>
            <span><strong>{child.nickname}</strong> · {child.login}</span>
            <span className="dialog-row">
              <button type="button" onClick={() => newPassword(child)}>{T.changePassword}</button>
              <button type="button" onClick={() => remove(child)}>{T.remove}</button>
            </span>
          </li>
        ))}
      </ul>
      <form onSubmit={add}>
        <h3>{T.addChild}</h3>
        <p>{T.childNameAdvice}</p>
        <label>
          {T.nickname}
          <input name="nickname" required maxLength={ACCOUNT_RULES.nicknameMax} autoComplete="off" />
        </label>
        <label>
          {T.childLogin}
          <input name="login" required pattern="[A-Za-z0-9._\-]{3,30}" title={T.childLoginRule} autoComplete="off" autoCapitalize="none" />
        </label>
        <label>
          {T.password}
          <input
            name="password"
            type="password"
            required
            minLength={ACCOUNT_RULES.childPasswordMin}
            maxLength={ACCOUNT_RULES.passwordMax}
            autoComplete="new-password"
          />
        </label>
        <label className="dialog-check">
          <input name="consent" type="checkbox" required />
          {T.consent}
        </label>
        <button type="submit">{T.addChild}</button>
      </form>
      {message && <p role="status">{message}</p>}
      {error && <p className="dialog-error" role="alert">{error}</p>}
    </section>
  );
}
