export const EVENT_MERGE_QUEUE = 'event-merge';
export const EVENT_AI_SUMMARY_QUEUE = 'event-ai-summary';

export const EVENT_MERGE_JOB = 'merge-all';
export const EVENT_AI_SUMMARY_JOB = 'ai-summary';

export type MergeAllJobPayload = {
  userId: string;
};

export type AiSummaryJobPayload = {
  userId: string;
  mergedEventId: string;
};

