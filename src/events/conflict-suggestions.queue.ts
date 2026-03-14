export const EVENT_CONFLICT_SUGGESTION_QUEUE = 'event-conflict-suggestion';
export const EVENT_CONFLICT_SUGGESTION_JOB = 'suggest';

export type ConflictSuggestionJobPayload = {
  userId: string;
  eventIds: string[];
  startTime: string;
  endTime: string;
  titles: string[];
};

