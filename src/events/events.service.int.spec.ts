import { In } from 'typeorm';
import { EventsService } from './events.service';
import { EventStatus } from './event-status.enum';
import { createPgMemDataSource } from '../test-utils/pgmem.util';
import { createMapCache } from '../test-utils/map-cache.util';
import { EventEntity } from './event.entity';
import { AuditLogEntity } from '../audit-logs/audit-log.entity';
import { UserEntity } from '../users/user.entity';

describe('EventsService (integration)', () => {
  it('merges overlapping events, marks originals, and writes audit logs (transaction-safe)', async () => {
    const dataSource = await createPgMemDataSource();
    const cache = createMapCache();

    const usersRepo = dataSource.getRepository(UserEntity);
    const eventsRepo = dataSource.getRepository(EventEntity);
    const auditRepo = dataSource.getRepository(AuditLogEntity);

    const user = await usersRepo.save(usersRepo.create({ email: 'a@b.com', name: 'A', password: 'x' }));

    const e1 = await eventsRepo.save(
      eventsRepo.create({
        userId: user.id,
        title: 'Planning',
        status: EventStatus.TODO,
        startTime: new Date('2026-01-01T10:00:00.000Z'),
        endTime: new Date('2026-01-01T10:30:00.000Z'),
        invitees: [],
        isMerged: false,
      }),
    );
    const e2 = await eventsRepo.save(
      eventsRepo.create({
        userId: user.id,
        title: 'Demo',
        status: EventStatus.IN_PROGRESS,
        startTime: new Date('2026-01-01T10:20:00.000Z'),
        endTime: new Date('2026-01-01T10:50:00.000Z'),
        invitees: [],
        isMerged: false,
      }),
    );
    await eventsRepo.save(
      eventsRepo.create({
        userId: user.id,
        title: 'Later',
        status: EventStatus.TODO,
        startTime: new Date('2026-01-01T12:00:00.000Z'),
        endTime: new Date('2026-01-01T12:30:00.000Z'),
        invitees: [],
        isMerged: false,
      }),
    );

    const service = new EventsService(
      dataSource,
      eventsRepo,
      auditRepo,
      usersRepo,
      cache as any,
      undefined as any,
    );

    const conflictsBefore = await service.listConflicts(user.id);
    expect(conflictsBefore.conflictCount).toBe(2);

    const result = await service.mergeAllOverlaps(user.id);
    expect(result.mergedGroups).toBe(1);
    expect(result.results[0].oldEventIds.sort()).toEqual([e1.id, e2.id].sort());

    const originals = await eventsRepo.find({ where: { id: In([e1.id, e2.id]) } });
    expect(originals.every((x) => x.isMerged)).toBe(true);
    expect(new Set(originals.map((x) => x.mergedIntoId)).size).toBe(1);

    const mergedEvents = await eventsRepo.find({ where: { id: originals[0].mergedIntoId! } });
    expect(mergedEvents).toHaveLength(1);
    expect(mergedEvents[0].mergedFrom?.sort()).toEqual([e1.id, e2.id].sort());
    expect(mergedEvents[0].title).toContain('Planning');
    expect(mergedEvents[0].title).toContain('Demo');

    const auditLogs = await auditRepo.find();
    expect(auditLogs).toHaveLength(1);
    expect(auditLogs[0].oldEventIds.sort()).toEqual([e1.id, e2.id].sort());
    expect(auditLogs[0].newEventId).toBe(mergedEvents[0].id);

    const conflictsAfter = await service.listConflicts(user.id);
    expect(conflictsAfter.conflictCount).toBe(0);

    await dataSource.destroy();
  });
});

