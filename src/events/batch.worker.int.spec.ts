import { BatchWorker } from './batch.worker';
import { EventStatus } from './event-status.enum';
import { createPgMemDataSource } from '../test-utils/pgmem.util';
import { UserEntity } from '../users/user.entity';
import { EventEntity } from './event.entity';

describe('BatchWorker (integration)', () => {
  it('bulk inserts events in a single transaction and inserts invitee join rows', async () => {
    const dataSource = await createPgMemDataSource();
    const usersRepo = dataSource.getRepository(UserEntity);
    const eventsRepo = dataSource.getRepository(EventEntity);

    const owner = await usersRepo.save(usersRepo.create({ email: 'owner@x.com', name: 'O', password: 'x' }));
    const invitee = await usersRepo.save(usersRepo.create({ email: 'inv@x.com', name: 'I', password: 'x' }));

    const worker = new BatchWorker(dataSource);
    const job = {
      data: {
        userId: owner.id,
        events: [
          {
            title: 'E1',
            status: EventStatus.TODO,
            startTime: '2026-01-01T10:00:00.000Z',
            endTime: '2026-01-01T10:30:00.000Z',
            inviteeIds: [invitee.id],
          },
          {
            title: 'E2',
            status: EventStatus.IN_PROGRESS,
            startTime: '2026-01-01T11:00:00.000Z',
            endTime: '2026-01-01T11:30:00.000Z',
            inviteeIds: [],
          },
        ],
      },
    } as any;

    const result = await worker.process(job);
    expect(result.inserted).toBe(2);

    const saved = await eventsRepo.find({ order: { startTime: 'ASC' } });
    expect(saved).toHaveLength(2);
    expect(saved[0].userId).toBe(owner.id);

    const joinRows = await dataSource.query('SELECT * FROM event_invitees');
    expect(joinRows).toHaveLength(1);

    await dataSource.destroy();
  });

  it('fails the whole batch if inviteeIds include a missing user', async () => {
    const dataSource = await createPgMemDataSource();
    const usersRepo = dataSource.getRepository(UserEntity);
    const eventsRepo = dataSource.getRepository(EventEntity);

    const owner = await usersRepo.save(usersRepo.create({ email: 'owner2@x.com', name: 'O2', password: 'x' }));

    const worker = new BatchWorker(dataSource);
    const job = {
      data: {
        userId: owner.id,
        events: [
          {
            title: 'E1',
            status: EventStatus.TODO,
            startTime: '2026-01-01T10:00:00.000Z',
            endTime: '2026-01-01T10:30:00.000Z',
            inviteeIds: ['00000000-0000-0000-0000-000000000000'],
          },
        ],
      },
    } as any;

    await expect(worker.process(job)).rejects.toThrow();
    expect(await eventsRepo.count()).toBe(0);

    await dataSource.destroy();
  });
});

