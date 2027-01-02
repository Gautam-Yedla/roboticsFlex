// Who is calling: the session cookie, and the guards the routes use.

import type { FastifyReply, FastifyRequest } from 'fastify';
import { ACCOUNT_HEADER } from '../../../shared/contract';
import type { Account } from '../../../shared/contract';
import type { Config } from '../config';
import { ApiError, forbidden, unauthorized } from '../errors';
import type { AccountRecord, AccountsRepository } from './accounts.repository';
import { hashToken, newToken } from './passwords';

const COOKIE = 'rf_session';

export const publicAccount = ({ id, role, login, nickname }: AccountRecord): Account => ({ id, role, login, nickname });

export function createSessions(accounts: AccountsRepository, config: Config) {
  const cookie = { path: '/', httpOnly: true, sameSite: 'strict', secure: config.secureCookies } as const;

  const current = (request: FastifyRequest): AccountRecord => {
    const token = request.cookies[COOKIE];
    const account = token ? accounts.bySession(hashToken(token)) : undefined;
    if (!account) throw unauthorized();
    const expected = request.headers[ACCOUNT_HEADER];
    if (expected && expected !== account.id) throw new ApiError(409, 'ACCOUNT_CHANGED', 'Someone else has signed in.');
    return account;
  };

  return {
    current,
    adult(request: FastifyRequest): AccountRecord {
      const account = current(request);
      if (account.role !== 'adult') throw forbidden('Only a parent or teacher can do that.');
      return account;
    },
    start(reply: FastifyReply, accountId: string): void {
      const token = newToken();
      const maxAge = config.sessionDays * 24 * 60 * 60;
      accounts.removeExpiredSessions();
      accounts.addSession(hashToken(token), accountId, new Date(Date.now() + maxAge * 1000).toISOString());
      reply.setCookie(COOKIE, token, { ...cookie, maxAge });
    },
    end(request: FastifyRequest, reply: FastifyReply): void {
      const token = request.cookies[COOKIE];
      if (token) accounts.removeSession(hashToken(token));
      reply.clearCookie(COOKIE, cookie);
    },
  };
}

export type Sessions = ReturnType<typeof createSessions>;
