export const EVENT_BATCH_QUEUE = 'event-batch';
export const EVENT_BATCH_JOB = 'batch-create';

export type BatchCreateJobPayload = {
  userId: string;
  events: import('./dto/create-batch-event.dto').CreateBatchEventDto[];
};
