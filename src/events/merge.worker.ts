import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Job, Queue } from 'bullmq';
import { EventsService } from './events.service';
import {
  AiSummaryJobPayload,
  EVENT_AI_SUMMARY_JOB,
  EVENT_AI_SUMMARY_QUEUE,
  EVENT_MERGE_QUEUE,
  MergeAllJobPayload,
} from './merge.queue';
import { NotificationsService } from '../notifications/notifications.service';

const WORKERS_AUTORUN = process.env.WORKERS_ENABLED !== 'false';

@Processor(EVENT_MERGE_QUEUE, { autorun: WORKERS_AUTORUN })
export class MergeWorker extends WorkerHost {
  constructor(
    private readonly eventsService: EventsService,
    @InjectQueue(EVENT_AI_SUMMARY_QUEUE) private readonly summaryQueue: Queue,
    private readonly notificationsService: NotificationsService,
  ) {
    super();
  }

  async process(job: Job<MergeAllJobPayload>): Promise<any> {
    const { userId } = job.data;

    const mergeResult = await this.eventsService.mergeAllOverlaps(userId);

    for (const item of mergeResult.results ?? []) {
      const payload: AiSummaryJobPayload = { userId, mergedEventId: item.newEventId };
      await this.summaryQueue.add(EVENT_AI_SUMMARY_JOB, payload, {
        removeOnComplete: true,
        removeOnFail: 100,
      });
    }

    this.notificationsService.mergeCompleted(userId, {
      userId,
      mergedGroups: mergeResult.mergedGroups,
      results: mergeResult.results,
    });

    return mergeResult;
  }
}
