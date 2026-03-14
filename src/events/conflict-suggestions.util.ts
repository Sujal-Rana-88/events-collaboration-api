import { createHash } from 'crypto';

export function conflictSuggestionCacheKey(userId: string, eventIdsSorted: string[]): string {
  const hash = createHash('sha256').update(eventIdsSorted.join(',')).digest('hex').slice(0, 24);
  return `event:conflictSuggestion:${userId}:${hash}`;
}

