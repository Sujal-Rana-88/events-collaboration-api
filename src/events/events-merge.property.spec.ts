import fc from 'fast-check';
import { buildOverlapGroups } from './events-merge.util';
import { EventEntity } from './event.entity';
import { EventStatus } from './event-status.enum';

function makeEvent(id: string, startMs: number, endMs: number): EventEntity {
  return {
    id,
    title: id,
    status: EventStatus.TODO,
    startTime: new Date(startMs),
    endTime: new Date(endMs),
    updatedAt: new Date(0),
  } as EventEntity;
}

function overlaps(a: EventEntity, b: EventEntity): boolean {
  return a.startTime <= b.endTime && b.startTime <= a.endTime;
}

describe('buildOverlapGroups (property)', () => {
  it('produces groups where no event overlaps across groups (when input is sorted by startTime)', () => {
    fc.assert(
      fc.property(
        fc
          .array(
            fc
              .record({
                start: fc.integer({ min: 0, max: 10_000 }),
                len: fc.integer({ min: 1, max: 1_000 }),
              })
              .map(({ start, len }) => ({ start, end: start + len })),
            { minLength: 1, maxLength: 50 },
          )
          .map((intervals) =>
            intervals
              .sort((a, b) => a.start - b.start)
              .map((it, idx) => makeEvent(String(idx), it.start, it.end)),
          ),
        (sortedEvents) => {
          const groups = buildOverlapGroups(sortedEvents);

          for (let i = 0; i < groups.length; i++) {
            for (let j = i + 1; j < groups.length; j++) {
              for (const a of groups[i].events) {
                for (const b of groups[j].events) {
                  if (overlaps(a, b)) return false;
                }
              }
            }
          }

          return true;
        },
      ),
    );
  });
});

