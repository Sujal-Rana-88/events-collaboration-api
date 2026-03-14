import { DynamicModule, Global, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { EVENT_AI_SUMMARY_QUEUE, EVENT_MERGE_QUEUE } from '../events/merge.queue';
import { EVENT_BATCH_QUEUE } from '../events/batch.queue';
import { EVENT_CONFLICT_SUGGESTION_QUEUE } from '../events/conflict-suggestions.queue';
import { parseRedisUrl } from '../common/utils/url.util';

@Global()
@Module({})
export class BullmqModule {
  static forRoot(): DynamicModule {
    const redisUrl = process.env.REDIS_URL;
    if (!redisUrl) {
      return { module: BullmqModule };
    }

    return {
      module: BullmqModule,
      imports: [
        BullModule.forRoot({
          connection: parseRedisUrl(redisUrl),
        }),
        BullModule.registerQueue(
          { name: EVENT_MERGE_QUEUE },
          { name: EVENT_AI_SUMMARY_QUEUE },
          { name: EVENT_BATCH_QUEUE },
          { name: EVENT_CONFLICT_SUGGESTION_QUEUE },
        ),
      ],
      exports: [BullModule],
    };
  }
}
