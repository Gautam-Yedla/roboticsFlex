import type { ChallengeInfo } from '../../../shared/contract';
import { TEXT } from '../../i18n/en';

export function challengeName({ group, key }: ChallengeInfo): string {
  const names: Record<string, { name: string }> = group === 'mission' ? TEXT.brain.missions : TEXT.starters;
  return names[key]?.name ?? key;
}
