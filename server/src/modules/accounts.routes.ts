import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { ACCOUNT_RULES, CONSENT_VERSION, LIBRARY_KINDS } from '../../../shared/contract';
import type { Config } from '../config';
import { ApiError, notFound } from '../errors';
import type { AccountsRepository, NewAccount } from './accounts.repository';
import { publicAccount, type Sessions } from './auth';
import type { LibraryRepository } from './library.repository';
import { hashPassword, verifyPassword } from './passwords';
import type { SharesRepository } from './shares.repository';

const text = (minLength: number, maxLength: number) => ({ type: 'string', minLength, maxLength }) as const;
const body = (properties: Record<string, unknown>) =>
  ({ body: { type: 'object', additionalProperties: false, required: Object.keys(properties), properties } }) as const;

const password = (min: number) => text(min, ACCOUNT_RULES.passwordMax);
const nickname = { ...text(1, ACCOUNT_RULES.nicknameMax), pattern: '\\S' };

interface Deps {
  accounts: AccountsRepository;
  library: LibraryRepository;
  shares: SharesRepository;
  sessions: Sessions;
  config: Config;
}

export function accountRoutes(app: FastifyInstance, { accounts, library, shares, sessions, config }: Deps): void {
  const limited = { config: { rateLimit: { max: config.rateLimit.sensitive, timeWindow: '1 minute' } } };
  // Checked when no account matches, so a wrong name takes as long to refuse as a wrong password.
  const decoy = hashPassword(randomUUID());

  const create = (account: NewAccount) => {
    // The database also refuses a duplicate; this check gives the caller a clear answer.
    if (accounts.byLogin(account.login)) throw new ApiError(409, 'LOGIN_TAKEN', 'That name is already used.');
    accounts.insert(account);
  };

  const ownChild = (parentId: string, id: string) => {
    const child = accounts.byId(id);
    if (!child || child.parentId !== parentId) throw notFound();
    return child;
  };

  app.post<{ Body: { email: string; password: string; nickname: string } }>(
    '/auth/register',
    {
      ...limited,
      schema: body({
        email: { ...text(3, ACCOUNT_RULES.emailMax), pattern: '^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$' },
        password: password(ACCOUNT_RULES.adultPasswordMin),
        nickname,
      }),
    },
    async (request, reply) => {
      const id = randomUUID();
      const passwordHash = await hashPassword(request.body.password);
      create({
        id, role: 'adult', login: request.body.email.toLowerCase(), nickname: request.body.nickname.trim(),
        passwordHash, parentId: null, consentVersion: null,
      });
      sessions.start(reply, id);
      reply.code(201);
      return publicAccount(accounts.byId(id)!);
    },
  );

  app.post<{ Body: { login: string; password: string } }>(
    '/auth/login',
    { ...limited, schema: body({ login: text(1, ACCOUNT_RULES.emailMax), password: password(1) }) },
    async (request, reply) => {
      const account = accounts.byLogin(request.body.login.trim().toLowerCase());
      const matches = await verifyPassword(request.body.password, account?.passwordHash ?? (await decoy));
      if (!account || !matches) throw new ApiError(401, 'WRONG_LOGIN', 'The name or password is wrong.');
      sessions.start(reply, account.id);
      return publicAccount(account);
    },
  );

  app.post('/auth/logout', async (request, reply) => {
    sessions.end(request, reply);
    return reply.code(204).send();
  });

  app.get('/auth/me', async (request) => publicAccount(sessions.current(request)));

  app.get('/account/children', async (request) => accounts.children(sessions.adult(request).id));

  app.post<{ Body: { login: string; password: string; nickname: string; consent: boolean } }>(
    '/account/children',
    {
      ...limited,
      schema: body({
        login: { type: 'string', pattern: ACCOUNT_RULES.childLoginPattern },
        password: password(ACCOUNT_RULES.childPasswordMin),
        nickname,
        consent: { type: 'boolean' },
      }),
    },
    async (request, reply) => {
      const parent = sessions.adult(request);
      if (!request.body.consent) throw new ApiError(400, 'CONSENT_REQUIRED', 'Consent is needed to add a child.');
      const passwordHash = await hashPassword(request.body.password);
      if (accounts.children(parent.id).length >= ACCOUNT_RULES.maxChildren) {
        throw new ApiError(409, 'LIMIT_REACHED', 'No more child accounts can be added.');
      }
      const id = randomUUID();
      create({
        id, role: 'child', login: request.body.login, nickname: request.body.nickname.trim(),
        passwordHash, parentId: parent.id, consentVersion: CONSENT_VERSION,
      });
      reply.code(201);
      return accounts.children(parent.id).find((child) => child.id === id);
    },
  );

  app.put<{ Params: { id: string }; Body: { password: string } }>(
    '/account/children/:id/password',
    { ...limited, schema: body({ password: password(ACCOUNT_RULES.childPasswordMin) }) },
    async (request, reply) => {
      const child = ownChild(sessions.adult(request).id, request.params.id);
      accounts.setPassword(child.id, await hashPassword(request.body.password));
      accounts.removeSessionsOf(child.id);
      return reply.code(204).send();
    },
  );

  app.delete<{ Params: { id: string } }>('/account/children/:id', async (request, reply) => {
    accounts.remove(ownChild(sessions.adult(request).id, request.params.id).id);
    return reply.code(204).send();
  });

  /** Everything kept about one account, and about the children of an adult. */
  app.get('/account/export', async (request) => {
    const account = sessions.current(request);
    const everything = (id: string) => ({
      library: Object.fromEntries(LIBRARY_KINDS.map((kind) => [kind, library.list(id, kind)])),
      shares: shares.ownedBy(id),
    });
    return {
      account: publicAccount(account),
      ...everything(account.id),
      children: accounts.children(account.id).map((child) => ({ ...child, consent: accounts.consent(child.id), ...everything(child.id) })),
    };
  });

  /** A child's account is removed by its adult, not by the child. */
  app.delete<{ Body: { password: string } }>(
    '/account',
    { ...limited, schema: body({ password: password(1) }) },
    async (request, reply) => {
      const account = sessions.adult(request);
      if (!(await verifyPassword(request.body.password, account.passwordHash))) {
        throw new ApiError(403, 'WRONG_PASSWORD', 'Wrong password.');
      }
      accounts.remove(account.id);
      sessions.end(request, reply);
      return reply.code(204).send();
    },
  );
}
