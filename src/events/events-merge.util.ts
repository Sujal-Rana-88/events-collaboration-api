import { EventEntity } from './event.entity';
import { EventStatus } from './event-status.enum';

export type OverlapGroup = {
  startTime: Date;
  endTime: Date;
  events: EventEntity[];
};

export function buildOverlapGroups(sortedEvents: EventEntity[]): OverlapGroup[] {
  const groups: OverlapGroup[] = [];
  if (sortedEvents.length === 0) return groups;

  let currentEvents: EventEntity[] = [sortedEvents[0]];
  let currentStart = sortedEvents[0].startTime;
  let currentEnd = sortedEvents[0].endTime;

  for (let index = 1; index < sortedEvents.length; index++) {
    const event = sortedEvents[index];

    if (event.startTime <= currentEnd) {
      currentEvents.push(event);
      if (event.endTime > currentEnd) currentEnd = event.endTime;
      continue;
    }

    groups.push({ startTime: currentStart, endTime: currentEnd, events: currentEvents });
    currentEvents = [event];
    currentStart = event.startTime;
    currentEnd = event.endTime;
  }

  groups.push({ startTime: currentStart, endTime: currentEnd, events: currentEvents });
  return groups;
}

const STATUS_PRIORITY: Record<EventStatus, number> = {
  [EventStatus.TODO]: 1,
  [EventStatus.IN_PROGRESS]: 2,
  [EventStatus.COMPLETED]: 3,
  [EventStatus.CANCELED]: 4,
};

export function pickMergedStatus(events: EventEntity[]): EventStatus {
  let best = events[0].status;
  let bestPriority = STATUS_PRIORITY[best];
  let bestUpdatedAt = events[0].updatedAt?.getTime?.() ?? 0;

  for (let index = 1; index < events.length; index++) {
    const candidate = events[index];
    const priority = STATUS_PRIORITY[candidate.status];
    const updatedAt = candidate.updatedAt?.getTime?.() ?? 0;

    if (priority > bestPriority || (priority === bestPriority && updatedAt > bestUpdatedAt)) {
      best = candidate.status;
      bestPriority = priority;
      bestUpdatedAt = updatedAt;
    }
  }

  return best;
}

export function concatTitles(events: EventEntity[]): string {
  return events.map((e) => e.title).filter(Boolean).join(' + ');
}

