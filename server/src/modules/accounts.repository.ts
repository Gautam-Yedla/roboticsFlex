import type { Account, ChildAccount, Role } from '../../../shared/contract';
import type { Database } from '../db';

export interface AccountRecord extends Account {
  passwordHash: string;
  parentId: string | null;
}

export interface NewAccount {
  id: string;
  role: Role;
  login: string;
  nickname: string;
  passwordHash: string;
  parentId: string | null;
  consentVersion: string | null;
}

const RECORD = 'a.id, a.role, a.login, a.nickname, a.password_hash AS passwordHash, a.parent_id AS parentId';

export function accountsRepository(db: Database) {
  const one = (sql: string, ...values: string[]) => db.prepare(sql).get(...values) as unknown as AccountRecord | undefined;

  return {
    insert(account: NewAccount): void {
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO accounts (id, role, login, nickname, password_hash, parent_id, consent_at, consent_version, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(account.id, account.role, account.login, account.nickname, account.passwordHash, account.parentId,
        account.consentVersion ? now : null, account.consentVersion, now);
    },
    byLogin: (login: string) => one(`SELECT ${RECORD} FROM accounts a WHERE a.login = ?`, login),
    byId: (id: string) => one(`SELECT ${RECORD} FROM accounts a WHERE a.id = ?`, id),
    children: (parentId: string) =>
      db.prepare('SELECT id, login, nickname, created_at AS createdAt FROM accounts WHERE parent_id = ? ORDER BY created_at, id')
        .all(parentId) as unknown as ChildAccount[],
    consent: (id: string) =>
      db.prepare('SELECT consent_at AS givenAt, consent_version AS version FROM accounts WHERE id = ?').get(id),
    setPassword: (id: string, passwordHash: string) => {
      db.prepare('UPDATE accounts SET password_hash = ? WHERE id = ?').run(passwordHash, id);
    },
    /** Sessions, saved items, shares and child accounts go with it. */
    remove: (id: string) => {
      db.prepare('DELETE FROM accounts WHERE id = ?').run(id);
    },

    addSession(tokenHash: string, accountId: string, expiresAt: string): void {
      db.prepare('INSERT INTO sessions (token_hash, account_id, expires_at) VALUES (?, ?, ?)').run(tokenHash, accountId, expiresAt);
    },
    bySession: (tokenHash: string) =>
      one(
        `SELECT ${RECORD} FROM sessions s JOIN accounts a ON a.id = s.account_id WHERE s.token_hash = ? AND s.expires_at > ?`,
        tokenHash, new Date().toISOString(),
      ),
    removeSession: (tokenHash: string) => {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    },
    removeSessionsOf: (accountId: string) => {
      db.prepare('DELETE FROM sessions WHERE account_id = ?').run(accountId);
    },
    removeExpiredSessions: () => {
      db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(new Date().toISOString());
    },
  };
}

export type AccountsRepository = ReturnType<typeof accountsRepository>;
