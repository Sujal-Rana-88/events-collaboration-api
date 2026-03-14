import { EventStatus } from './event-status.enum';
import { buildOverlapGroups, pickMergedStatus } from './events-merge.util';
import { EventEntity } from './event.entity';

function e(partial: Partial<EventEntity>): EventEntity {
  return {
    id: partial.id ?? 'id',
    title: partial.title ?? 't',
    status: partial.status ?? EventStatus.TODO,
    startTime: partial.startTime ?? new Date('2026-01-01T10:00:00.000Z'),
    endTime: partial.endTime ?? new Date('2026-01-01T11:00:00.000Z'),
    updatedAt: partial.updatedAt ?? new Date('2026-01-01T00:00:00.000Z'),
  } as EventEntity;
}

describe('events-merge.util', () => {
  it('groups overlaps transitively in a single linear scan', () => {
    const events = [
      e({
        id: 'a',
        startTime: new Date('2026-01-01T10:00:00.000Z'),
        endTime: new Date('2026-01-01T10:30:00.000Z'),
      }),
      e({
        id: 'b',
        startTime: new Date('2026-01-01T10:20:00.000Z'),
        endTime: new Date('2026-01-01T10:40:00.000Z'),
      }),
      e({
        id: 'c',
        startTime: new Date('2026-01-01T10:39:00.000Z'),
        endTime: new Date('2026-01-01T11:00:00.000Z'),
      }),
      e({
        id: 'd',
        startTime: new Date('2026-01-01T12:00:00.000Z'),
        endTime: new Date('2026-01-01T13:00:00.000Z'),
      }),
    ];

    const groups = buildOverlapGroups(events);
    expect(groups).toHaveLength(2);
    expect(groups[0].events.map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(groups[1].events.map((x) => x.id)).toEqual(['d']);
  });

  it('picks merged status consistently by priority and updatedAt tiebreaker', () => {
    const events = [
      e({ status: EventStatus.TODO, updatedAt: new Date('2026-01-01T00:00:00.000Z') }),
      e({ status: EventStatus.IN_PROGRESS, updatedAt: new Date('2026-01-02T00:00:00.000Z') }),
      e({ status: EventStatus.IN_PROGRESS, updatedAt: new Date('2026-01-03T00:00:00.000Z') }),
    ];

    expect(pickMergedStatus(events)).toBe(EventStatus.IN_PROGRESS);
  });
});

