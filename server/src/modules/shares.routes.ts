// Short links. Making one needs an account; opening one does not, and says nothing about who made it.

import { randomInt } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { SHARE_CODE_PATTERN, SHARE_QUOTA } from '../../../shared/contract';
import type { ShareRequest } from '../../../shared/contract';
import { sceneFingerprint } from '../../../src/engine/scene';
import type { Config } from '../config';
import { notFound } from '../errors';
import type { Sessions } from './auth';
import { checkedScene } from './scenes';
import type { SharesRepository } from './shares.repository';

/** No 0, 1, I or O, which are easy to mistake when read aloud. */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

export function shareRoutes(app: FastifyInstance, shares: SharesRepository, sessions: Sessions, config: Config): void {
  app.post<{ Body: ShareRequest }>(
    '/shares',
    {
      // Each new link stores a scene, so making them is limited more tightly than reading.
      config: { rateLimit: { max: config.rateLimit.sensitive, timeWindow: '1 minute' } },
      schema: {
        body: {
          type: 'object', additionalProperties: false, required: ['scene', 'mode'],
          properties: { scene: { type: 'object' }, mode: { enum: ['run', 'challenge'] } },
        },
      },
    },
    async (request, reply) => {
      const account = sessions.current(request);
      const { mode } = request.body;
      const scene = { ...checkedScene(request.body.scene), mode };
      // A challenge never carries the answer, whatever the sender's app did.
      if (mode === 'challenge') scene.rules = [];
      const fingerprint = sceneFingerprint(scene);
      let code = shares.codeFor(account.id, mode, fingerprint);
      if (!code) {
        code = newCode();
        shares.add({ code, accountId: account.id, mode, fingerprint, scene: JSON.stringify(scene) }, SHARE_QUOTA);
        reply.code(201);
      }
      return { code };
    },
  );

  app.get<{ Params: { code: string } }>(
    '/shares/:code',
    { schema: { params: { type: 'object', properties: { code: { type: 'string', pattern: SHARE_CODE_PATTERN } } } } },
    async (request) => {
      const scene = shares.sceneByCode(request.params.code);
      if (!scene) throw notFound();
      return { scene: JSON.parse(scene) };
    },
  );
}
