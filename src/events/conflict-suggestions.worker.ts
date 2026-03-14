import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject, Injectable } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import type { Cache } from 'cache-manager';
import { OpenAI } from 'openai';
import {
  ConflictSuggestionJobPayload,
  EVENT_CONFLICT_SUGGESTION_QUEUE,
} from './conflict-suggestions.queue';
import { conflictSuggestionCacheKey } from './conflict-suggestions.util';

const WORKERS_AUTORUN = process.env.WORKERS_ENABLED !== 'false';

@Injectable()
@Processor(EVENT_CONFLICT_SUGGESTION_QUEUE, { autorun: WORKERS_AUTORUN })
export class ConflictSuggestionsWorker extends WorkerHost {
  private readonly openai?: OpenAI;

  constructor(@Inject(CACHE_MANAGER) private readonly cache: Cache) {
    super();
    if (process.env.OPENAI_API_KEY) {
      this.openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    }
  }

  async process(job: Job<ConflictSuggestionJobPayload>): Promise<any> {
    const { userId, eventIds, startTime, endTime, titles } = job.data;
    const idsSorted = [...eventIds].sort();
    const key = conflictSuggestionCacheKey(userId, idsSorted);

    const existing = await this.cache.get<string>(key);
    if (existing) return { cached: true, suggestion: existing };

    const fallback = `Conflicting events (${titles.length}) overlap from ${startTime} to ${endTime}. Consider merging: ${titles.join(
      ' + ',
    )}.`;

    const suggestion = await this.generateSuggestion({ titles, startTime, endTime, fallback });
    await this.cache.set(key, suggestion, 60 * 60 * 24);
    return { cached: false, suggestion };
  }

  private async generateSuggestion(input: {
    titles: string[];
    startTime: string;
    endTime: string;
    fallback: string;
  }): Promise<string> {
    if (!this.openai) return input.fallback;

    try {
      const response = await this.openai.chat.completions.create({
        model: process.env.OPENAI_MODEL ?? 'gpt-4.1-mini',
        messages: [
          {
            role: 'system',
            content:
              'You suggest a single short sentence for resolving overlapping calendar events. Keep it actionable.',
          },
          {
            role: 'user',
            content: `Overlap window: ${input.startTime} - ${input.endTime}\nTitles: ${input.titles.join(
              ' | ',
            )}`,
          },
        ],
        temperature: 0.2,
      });

      const text = response.choices?.[0]?.message?.content?.trim();
      return text || input.fallback;
    } catch {
      return input.fallback;
    }
  }
}

