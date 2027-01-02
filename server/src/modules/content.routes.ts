// The ready-made places and missions, served as challenges. The data is the app's own.

import type { FastifyInstance } from 'fastify';
import type { ChallengeGroup, ChallengeInfo } from '../../../shared/contract';
import type { Scene } from '../../../src/engine/types';
import { missions } from '../../../src/parts/missions';
import { starters } from '../../../src/parts/places';
import { workshopStarters } from '../../../src/parts/workshop';
import { notFound } from '../errors';

const GROUPS: Record<ChallengeGroup, Record<string, Scene>> = { starter: starters, workshop: workshopStarters, mission: missions };

const CHALLENGES = new Map(
  (Object.keys(GROUPS) as ChallengeGroup[]).flatMap((group) =>
    Object.entries(GROUPS[group]).map(([key, scene]) => {
      const info: ChallengeInfo = { id: `${group}-${key}`, group, key };
      return [info.id, { info, scene }] as const;
    }),
  ),
);

export function contentRoutes(app: FastifyInstance): void {
  app.get('/content/challenges', async () => [...CHALLENGES.values()].map((challenge) => challenge.info));

  app.get<{ Params: { id: string } }>('/content/challenges/:id', async (request) => {
    const challenge = CHALLENGES.get(request.params.id);
    if (!challenge) throw notFound();
    return { scene: challenge.scene };
  });
}
