// Puts the server together. Tests build it with an in-memory database and never open a port.

import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyError } from 'fastify';
import { API_PREFIX } from '../../shared/contract';
import type { Config } from './config';
import { openDatabase } from './db';
import { ApiError } from './errors';
import { accountsRepository } from './modules/accounts.repository';
import { accountRoutes } from './modules/accounts.routes';
import { createSessions } from './modules/auth';
import { contentRoutes } from './modules/content.routes';
import { libraryRepository } from './modules/library.repository';
import { libraryRoutes } from './modules/library.routes';
import { sharesRepository } from './modules/shares.repository';
import { shareRoutes } from './modules/shares.routes';

/** Above the largest scene, with room for its envelope. */
const BODY_LIMIT = 64 * 1024;

const sameHost = (origin: string, host: string | undefined) => {
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
};

export async function buildApp(config: Config) {
  const db = openDatabase(config.databasePath);
  const accounts = accountsRepository(db);
  const library = libraryRepository(db);
  const shares = sharesRepository(db);
  const sessions = createSessions(accounts, config);

  const app = Fastify({
    bodyLimit: BODY_LIMIT,
    logger: config.log,
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false } },
  });
  app.addHook('onClose', async () => db.close());
  // Only JSON is read, so a plain web form on another site cannot send anything.
  app.removeContentTypeParser('text/plain');

  app.setErrorHandler((error: FastifyError | ApiError, request, reply) => {
    const send = (status: number, code: string, message: string) => reply.code(status).send({ error: { code, message } });
    if (error instanceof ApiError) return send(error.status, error.code, error.message);
    const status = error.statusCode ?? 500;
    if (status === 429) return send(429, 'TOO_MANY_REQUESTS', 'Too many tries. Wait a minute and try again.');
    if (status < 500) return send(status, 'BAD_REQUEST', 'Some details are missing or not valid.');
    request.log.error(error);
    return send(500, 'SERVER_ERROR', 'Something went wrong.');
  });
  app.setNotFoundHandler((_request, reply) => reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Not found.' } }));

  app.addHook('onRequest', async (request, reply) => {
    reply.header('Cache-Control', 'no-store').header('X-Content-Type-Options', 'nosniff');
    const { origin, host } = request.headers;
    if (request.method !== 'GET' && origin && !sameHost(origin, host)) {
      throw new ApiError(403, 'FORBIDDEN', 'Requests from other sites are not accepted.');
    }
  });

  await app.register(cookie);
  await app.register(rateLimit, { max: config.rateLimit.general, timeWindow: '1 minute' });

  await app.register(
    async (api) => {
      api.get('/health', async () => {
        db.prepare('SELECT 1').get();
        return { status: 'ok' };
      });
      accountRoutes(api, { accounts, library, shares, sessions, config });
      libraryRoutes(api, library, sessions);
      shareRoutes(api, shares, sessions, config);
      contentRoutes(api);
    },
    { prefix: API_PREFIX },
  );

  return app;
}
