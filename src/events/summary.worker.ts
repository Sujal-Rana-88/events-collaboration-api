import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Inject, Injectable } from '@nestjs/common';
import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import type { Cache } from 'cache-manager';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OpenAI } from 'openai';
import { EventEntity } from './event.entity';
import { AiSummaryJobPayload, EVENT_AI_SUMMARY_QUEUE } from './merge.queue';

const WORKERS_AUTORUN = process.env.WORKERS_ENABLED !== 'false';

@Injectable()
@Processor(EVENT_AI_SUMMARY_QUEUE, { autorun: WORKERS_AUTORUN })
export class SummaryWorker extends WorkerHost {
  private readonly openai?: OpenAI;

  constructor(
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
    @InjectRepository(EventEntity) private readonly eventsRepo: Repository<EventEntity>,
  ) {
    super();
    if (process.env.OPENAI_API_KEY) {
      this.openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
    }
  }

  async process(job: Job<AiSummaryJobPayload>): Promise<any> {
    const { mergedEventId } = job.data;

    const cacheKey = `event:summary:${mergedEventId}`;
    const existing = await this.cache.get<string>(cacheKey);
    if (existing) return { cached: true, summary: existing };

    const event = await this.eventsRepo.findOne({ where: { id: mergedEventId } });
    if (!event) return { cached: false, summary: null };

    const summary = await this.generateSummary(event);
    await this.cache.set(cacheKey, summary, 60 * 60 * 24);

    return { cached: false, summary };
  }

  private async generateSummary(event: EventEntity): Promise<string> {
    const fallback = `Merged event from ${event.mergedFrom?.length ?? 0} overlapping events: ${event.title}.`;

    if (!this.openai) return fallback;

    try {
      const response = await this.openai.chat.completions.create({
        model: process.env.OPENAI_MODEL ?? 'gpt-4.1-mini',
        messages: [
          {
            role: 'system',
            content:
              'You are a backend assistant. Produce a single short sentence summary for a merged calendar event.',
          },
          {
            role: 'user',
            content: `Titles: ${event.title}\nMergedFromCount: ${event.mergedFrom?.length ?? 0}`,
          },
        ],
        temperature: 0.2,
      });

      const text = response.choices?.[0]?.message?.content?.trim();
      return text || fallback;
    } catch {
      return fallback;
    }
  }
}
