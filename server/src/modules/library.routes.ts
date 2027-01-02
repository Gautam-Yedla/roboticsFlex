import type { FastifyInstance } from 'fastify';
import { ITEM_ID_PATTERN, LIBRARY_KINDS, LIBRARY_QUOTA, SYNC_PAGE, TITLE_MAX } from '../../../shared/contract';
import type { BuildData, CreationData, LibraryKind, RunData } from '../../../shared/contract';
import { LIMITS } from '../../../src/engine/scene';
import { ApiError, notFound } from '../errors';
import type { Sessions } from './auth';
import type { LibraryRepository } from './library.repository';
import { checkRobot, checkedScene } from './scenes';

const object = (properties: Record<string, unknown>) =>
  ({ type: 'object', additionalProperties: false, required: Object.keys(properties), properties }) as const;
const title = { type: 'string', maxLength: TITLE_MAX };

const BODIES = {
  creations: object({ title, savedAt: { type: 'string', maxLength: 30 }, scene: { type: 'object' } }),
  builds: object({ title, robot: { type: 'object' } }),
  runs: object({
    place: { type: 'string', maxLength: LIMITS.textBytes },
    rules: { type: 'string', maxLength: LIMITS.textBytes },
    passed: { type: 'boolean' },
  }),
} as const;

/** What is stored for each kind, after checking it. */
const CHECKS: Record<LibraryKind, (data: any) => CreationData | BuildData | RunData> = {
  creations: (data: CreationData) => ({ ...data, scene: checkedScene(data.scene) }),
  builds: (data: BuildData) => {
    checkRobot(data.robot);
    return data;
  },
  runs: (data: RunData) => data,
};

const params = { type: 'object', properties: { id: { type: 'string', pattern: ITEM_ID_PATTERN } } } as const;

export function libraryRoutes(app: FastifyInstance, library: LibraryRepository, sessions: Sessions): void {
  app.get<{ Querystring: { since?: string } }>(
    '/library/changes',
    { schema: { querystring: { type: 'object', properties: { since: { type: 'string', pattern: '^[0-9]{1,15}$' } } } } },
    async (request) => library.changes(sessions.current(request).id, Number(request.query.since ?? 0), SYNC_PAGE),
  );

  app.patch<{ Params: { id: string }; Body: { title: string } }>(
    '/library/creations/:id',
    { schema: { params, body: object({ title: { ...title, minLength: 1 } }) } },
    async (request, reply) => {
      const { id: accountId } = sessions.current(request);
      const found = library.find(accountId, 'creations', request.params.id);
      if (!found || found.deleted) throw notFound();
      const data = found.data as CreationData;
      if (data.title !== request.body.title) {
        library.replace(accountId, 'creations', found.id, { ...data, title: request.body.title });
      }
      return reply.code(204).send();
    },
  );

  for (const kind of LIBRARY_KINDS) {
    const path = `/library/${kind}`;

    app.get(path, async (request) => library.list(sessions.current(request).id, kind));

    app.get<{ Params: { id: string } }>(`${path}/:id`, { schema: { params } }, async (request) => {
      const found = library.find(sessions.current(request).id, kind, request.params.id);
      if (!found || found.deleted) throw notFound();
      return found;
    });

    // Sending the same item twice changes nothing, so a retry after a lost connection is safe.
    app.put<{ Params: { id: string }; Body: unknown }>(
      `${path}/:id`,
      { schema: { params, body: BODIES[kind] } },
      async (request, reply) => {
        const { id: accountId } = sessions.current(request);
        const found = library.find(accountId, kind, request.params.id);
        if (found?.deleted) throw new ApiError(410, 'DELETED', 'This was deleted.');
        if (!found) {
          const data = CHECKS[kind](request.body);
          // As in the browser, the oldest items make room for new ones.
          library.add(accountId, kind, request.params.id, data, LIBRARY_QUOTA[kind]);
        }
        return reply.code(204).send();
      },
    );

    app.delete<{ Params: { id: string } }>(`${path}/:id`, { schema: { params } }, async (request, reply) => {
      library.markDeleted(sessions.current(request).id, kind, request.params.id, LIBRARY_QUOTA[kind]);
      return reply.code(204).send();
    });
  }
}
