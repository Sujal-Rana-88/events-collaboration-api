import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { InjectQueue } from '@nestjs/bullmq';
import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { EventEntity } from './event.entity';
import { buildOverlapGroups, concatTitles, pickMergedStatus } from './events-merge.util';
import { AuditLogEntity } from '../audit-logs/audit-log.entity';
import { UserEntity } from '../users/user.entity';
import type { Cache } from 'cache-manager';
import { Queue } from 'bullmq';
import {
  ConflictSuggestionJobPayload,
  EVENT_CONFLICT_SUGGESTION_JOB,
  EVENT_CONFLICT_SUGGESTION_QUEUE,
} from './conflict-suggestions.queue';
import { conflictSuggestionCacheKey } from './conflict-suggestions.util';

@Injectable()
export class EventsService {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(EventEntity) private readonly eventsRepo: Repository<EventEntity>,
    @InjectRepository(AuditLogEntity) private readonly auditRepo: Repository<AuditLogEntity>,
    @InjectRepository(UserEntity) private readonly usersRepo: Repository<UserEntity>,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
    @Optional()
    @InjectQueue(EVENT_CONFLICT_SUGGESTION_QUEUE)
    private readonly conflictSuggestionQueue?: Queue,
  ) {}

  async create(userId: string, dto: CreateEventDto) {
    const invitees = await this.resolveInvitees(dto.inviteeIds);

    const startTime = new Date(dto.startTime);
    const endTime = new Date(dto.endTime);
    if (startTime >= endTime) {
      throw new BadRequestException('startTime must be earlier than endTime');
    }

    const entity = this.eventsRepo.create({
      userId,
      title: dto.title,
      description: dto.description ?? null,
      status: dto.status,
      startTime,
      endTime,
      invitees,
    });
    const saved = await this.eventsRepo.save(entity);
    return this.eventsRepo.findOneOrFail({ where: { id: saved.id }, relations: { invitees: true } });
  }

  async findOne(id: string) {
    const event = await this.eventsRepo.findOne({ where: { id }, relations: { invitees: true } });
    if (!event) throw new NotFoundException('Event not found');
    return event;
  }

  async update(id: string, dto: UpdateEventDto) {
    const event = await this.eventsRepo.findOne({ where: { id }, relations: { invitees: true } });
    if (!event) throw new NotFoundException('Event not found');

    if (dto.userId !== undefined) event.userId = dto.userId;
    if (dto.title !== undefined) event.title = dto.title;
    if (dto.description !== undefined) event.description = dto.description;
    if (dto.status !== undefined) event.status = dto.status;
    if (dto.startTime !== undefined) event.startTime = new Date(dto.startTime);
    if (dto.endTime !== undefined) event.endTime = new Date(dto.endTime);

    if (dto.inviteeIds !== undefined) {
      event.invitees = await this.resolveInvitees(dto.inviteeIds);
    }

    if (event.startTime >= event.endTime) {
      throw new BadRequestException('startTime must be earlier than endTime');
    }

    await this.eventsRepo.save(event);
    return this.findOne(id);
  }

  async remove(id: string, userId: string) {
    const existing = await this.eventsRepo.findOne({ where: { id } });
    if (!existing) throw new NotFoundException('Event not found');
    if (existing.userId && existing.userId !== userId) {
      throw new ForbiddenException('You can only delete your own events');
    }
    await this.eventsRepo.delete({ id });
  }

  batchCreate(_events: CreateEventDto[]) {
    // Batch insert logic is part of the assignment, but not implemented yet.
    return { accepted: true };
  }

  async listConflicts(userId: string) {
    const events = await this.eventsRepo.find({
      where: { userId, isMerged: false },
      order: { startTime: 'ASC' },
    });

    const groups = buildOverlapGroups(events);
    const conflictGroupsRaw = groups.filter((g) => g.events.length > 1);
    const conflictGroups = await Promise.all(
      conflictGroupsRaw.map(async (group) => {
        const eventIdsSorted = group.events.map((e) => e.id).sort();
        const key = conflictSuggestionCacheKey(userId, eventIdsSorted);
        const suggestion = (await this.cache.get<string>(key)) ?? null;

        if (!suggestion && this.conflictSuggestionQueue) {
          const payload: ConflictSuggestionJobPayload = {
            userId,
            eventIds: eventIdsSorted,
            startTime: group.startTime.toISOString(),
            endTime: group.endTime.toISOString(),
            titles: group.events.map((e) => e.title),
          };
          void this.conflictSuggestionQueue.add(EVENT_CONFLICT_SUGGESTION_JOB, payload, {
            removeOnComplete: true,
            removeOnFail: 100,
          });
        }

        return { ...group, aiSuggestion: suggestion, aiSuggestionCacheKey: key };
      }),
    );
    const conflictEventIds = Array.from(
      new Set(conflictGroups.flatMap((g) => g.events.map((e) => e.id))),
    );

    return {
      userId,
      conflictGroups,
      conflictEventIds,
      conflictCount: conflictEventIds.length,
    };
  }

  async mergeAllOverlaps(userId: string) {
    return this.dataSource.transaction(async (manager) => {
      const txEventsRepo = manager.getRepository(EventEntity);
      const txAuditRepo = manager.getRepository(AuditLogEntity);

      const events = await txEventsRepo.find({
        where: { userId, isMerged: false },
        order: { startTime: 'ASC' },
      });

      const overlapGroups = buildOverlapGroups(events).filter((g) => g.events.length > 1);
      const results: { newEventId: string; oldEventIds: string[] }[] = [];

      for (const group of overlapGroups) {
        const oldEventIds = group.events.map((e) => e.id);

        const merged = txEventsRepo.create({
          userId,
          title: concatTitles(group.events),
          description: null,
          status: pickMergedStatus(group.events),
          startTime: group.startTime,
          endTime: group.endTime,
          invitees: [],
          mergedFrom: oldEventIds,
          isMerged: false,
          mergedIntoId: null,
        });

        const savedMerged = await txEventsRepo.save(merged);

        await txEventsRepo.update(
          { id: In(oldEventIds) },
          { isMerged: true, mergedIntoId: savedMerged.id },
        );

        await txAuditRepo.save(
          txAuditRepo.create({
            userId,
            oldEventIds,
            newEventId: savedMerged.id,
          }),
        );

        results.push({ newEventId: savedMerged.id, oldEventIds });
      }

      return { mergedGroups: results.length, results };
    });
  }

  private async resolveInvitees(inviteeIds: string[] | undefined): Promise<UserEntity[]> {
    if (!inviteeIds || inviteeIds.length === 0) return [];

    const uniqueIds = Array.from(new Set(inviteeIds));
    const users = await this.usersRepo.find({ where: { id: In(uniqueIds) } });

    if (users.length !== uniqueIds.length) {
      const found = new Set(users.map((u) => u.id));
      const missing = uniqueIds.filter((id) => !found.has(id));
      throw new BadRequestException({
        message: 'Some inviteeIds do not exist',
        missingInviteeIds: missing,
      });
    }

    return users;
  }
}
