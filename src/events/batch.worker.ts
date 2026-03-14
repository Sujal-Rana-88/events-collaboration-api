import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { DataSource } from 'typeorm';
import { EventEntity } from './event.entity';
import { EVENT_BATCH_QUEUE, BatchCreateJobPayload } from './batch.queue';
import { UserEntity } from '../users/user.entity';

const WORKERS_AUTORUN = process.env.WORKERS_ENABLED !== 'false';

@Processor(EVENT_BATCH_QUEUE, { autorun: WORKERS_AUTORUN })
export class BatchWorker extends WorkerHost {
  constructor(private readonly dataSource: DataSource) {
    super();
  }

  async process(job: Job<BatchCreateJobPayload>): Promise<any> {
    const { events, userId } = job.data;

    return this.dataSource.transaction(async (manager) => {
      const user = await manager.getRepository(UserEntity).findOne({ where: { id: userId } });
      if (!user) {
        throw new Error('User not found');
      }

      if (!Array.isArray(events) || events.length === 0) {
        throw new Error('Empty batch');
      }
      if (events.length > 500) {
        throw new Error('Batch exceeds 500 events');
      }

      for (const dto of events) {
        const start = new Date(dto.startTime);
        const end = new Date(dto.endTime);
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start >= end) {
          throw new Error('Invalid startTime/endTime');
        }
      }

      const values = events.map((dto) => ({
        userId: user.id,
        title: dto.title,
        description: dto.description ?? null,
        status: dto.status,
        startTime: new Date(dto.startTime),
        endTime: new Date(dto.endTime),
        mergedFrom: null,
        isMerged: false,
        mergedIntoId: null,
      }));

      // Validate invitees up-front to avoid partial writes and keep the batch atomic.
      const allInviteeIds = Array.from(new Set(events.flatMap((e) => e.inviteeIds ?? [])));
      if (allInviteeIds.length > 0) {
        const inviteeCount = await manager
          .getRepository(UserEntity)
          .createQueryBuilder('u')
          .where('u.id IN (:...ids)', { ids: allInviteeIds })
          .getCount();
        if (inviteeCount !== allInviteeIds.length) {
          throw new Error('Some inviteeIds do not exist');
        }
      }

      const insertResult = await manager
        .createQueryBuilder()
        .insert()
        .into(EventEntity)
        .values(values)
        .returning(['id'])
        .execute();

      const insertedIds = insertResult.identifiers.map((i) => i.id as string);

      const inviteeRows: { eventId: string; userId: string }[] = [];
      for (let index = 0; index < events.length; index++) {
        const eventId = insertedIds[index];
        const inviteeIds = events[index].inviteeIds ?? [];
        for (const inviteeId of inviteeIds) {
          inviteeRows.push({ eventId, userId: inviteeId });
        }
      }

      if (inviteeRows.length > 0) {
        await manager
          .createQueryBuilder()
          .insert()
          .into('event_invitees')
          .values(inviteeRows)
          .execute();
      }

      return { inserted: insertedIds.length, insertedIds };
    });
  }
}
