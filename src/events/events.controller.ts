import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Optional,
  Param,
  Patch,
  ParseUUIDPipe,
  Post,
  Req,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Throttle } from '@nestjs/throttler';
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { EventsService } from './events.service';
import { CreateEventDto } from './dto/create-event.dto';
import { UpdateEventDto } from './dto/update-event.dto';
import { BatchEventsDto } from './dto/batch-events.dto';
import { EVENT_MERGE_JOB, EVENT_MERGE_QUEUE, MergeAllJobPayload } from './merge.queue';
import { EVENT_BATCH_JOB, EVENT_BATCH_QUEUE } from './batch.queue';

@Controller('events')
@ApiTags('Events')
@ApiBearerAuth()
@ApiUnauthorizedResponse({ description: 'Missing/invalid JWT' })
export class EventsController {
  constructor(
    private readonly eventsService: EventsService,
    @Optional()
    @InjectQueue(EVENT_MERGE_QUEUE)
    private readonly mergeQueue?: Queue,
    @Optional()
    @InjectQueue(EVENT_BATCH_QUEUE)
    private readonly batchQueue?: Queue,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create an event' })
  @ApiBody({
    type: CreateEventDto,
    examples: {
      example: {
        summary: 'Create event',
        value: {
          title: 'Team Planning',
          description: 'Sprint planning',
          status: 'TODO',
          startTime: '2026-03-13T10:00:00.000Z',
          endTime: '2026-03-13T11:00:00.000Z',
          inviteeIds: ['uuid-user-1', 'uuid-user-2'],
        },
      },
    },
  })
  @ApiCreatedResponse({
    description: 'Created event',
    schema: {
      example: {
        id: 'uuid-event',
        userId: 'uuid-user',
        title: 'Team Planning',
        description: 'Sprint planning',
        status: 'TODO',
        startTime: '2026-03-13T10:00:00.000Z',
        endTime: '2026-03-13T11:00:00.000Z',
        invitees: [{ id: 'uuid-user-1', email: 'bob@example.com', name: 'Bob' }],
        mergedFrom: null,
        isMerged: false,
        mergedIntoId: null,
        createdAt: '2026-03-13T09:59:00.000Z',
        updatedAt: '2026-03-13T09:59:00.000Z',
      },
    },
  })
  create(@Req() req: any, @Body() dto: CreateEventDto) {
    return this.eventsService.create(req.user.id, dto);
  }

  @Post('batch')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { ttl: 10, limit: 2 } })
  @ApiOperation({ summary: 'Queue a batch event creation job (up to 500 events)' })
  @ApiBody({
    type: BatchEventsDto,
    examples: {
      example: {
        summary: 'Batch create',
        value: {
          events: [
            {
              title: 'E1',
              status: 'TODO',
              startTime: '2026-03-13T10:00:00.000Z',
              endTime: '2026-03-13T10:30:00.000Z',
              inviteeIds: ['uuid-user-1'],
            },
          ],
        },
      },
    },
  })
  @ApiCreatedResponse({
    description: 'Batch job queued',
    schema: {
      example: {
        message: 'Batch event creation job queued successfully.',
        status: 'queued',
        count: 1,
      },
    },
  })
  async batch(@Req() req: any, @Body() dto: BatchEventsDto) {
    if (!this.batchQueue) {
      throw new ServiceUnavailableException('Redis/BullMQ is not configured (missing REDIS_URL).');
    }

    await this.batchQueue.add(
      EVENT_BATCH_JOB,
      { userId: req.user.id, events: dto.events },
      { removeOnComplete: true, removeOnFail: 100 },
    );

    return {
      message: 'Batch event creation job queued successfully.',
      status: 'queued',
      count: dto.events.length,
    };
  }

  @Post('merge-all/:userId')
  @HttpCode(200)
  @Throttle({ default: { ttl: 10, limit: 3 } })
  @ApiOperation({ summary: 'Queue a background merge job for all overlapping events' })
  @ApiParam({ name: 'userId', description: 'Must match the authenticated user id' })
  @ApiOkResponse({
    description: 'Merge job queued',
    schema: {
      example: {
        message:
          'Merge job queued successfully. Event conflicts will be processed asynchronously.',
        userId: 'uuid-user',
      },
    },
  })
  @ApiForbiddenResponse({ description: 'userId does not match token user' })
  mergeAll(
    @Req() req: any,
    @Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string,
  ) {
    if (req.user.id !== userId) {
      throw new ForbiddenException('Cannot merge events for a different user.');
    }
    if (!this.mergeQueue) {
      throw new ServiceUnavailableException('Redis/BullMQ is not configured (missing REDIS_URL).');
    }

    const payload: MergeAllJobPayload = { userId };
    void this.mergeQueue.add(EVENT_MERGE_JOB, payload, {
      removeOnComplete: true,
      removeOnFail: 100,
    });

    return {
      message:
        'Merge job queued successfully. Event conflicts will be processed asynchronously.',
      userId,
    };
  }

  @Get('conflicts/:userId')
  @ApiOperation({ summary: 'List unresolved event overlaps (conflicts) for a user' })
  @ApiParam({ name: 'userId', description: 'Must match the authenticated user id' })
  @ApiOkResponse({
    description: 'Conflicts',
    schema: {
      example: {
        userId: 'uuid-user',
        conflictCount: 2,
        conflictEventIds: ['uuid-e1', 'uuid-e2'],
        conflictGroups: [
          {
            startTime: '2026-03-13T10:00:00.000Z',
            endTime: '2026-03-13T11:00:00.000Z',
            aiSuggestion: null,
            events: [
              { id: 'uuid-e1', title: 'Planning', startTime: '...', endTime: '...' },
              { id: 'uuid-e2', title: 'Demo', startTime: '...', endTime: '...' },
            ],
          },
        ],
      },
    },
  })
  @ApiForbiddenResponse({ description: 'userId does not match token user' })
  conflicts(
    @Req() req: any,
    @Param('userId', new ParseUUIDPipe({ version: '4' })) userId: string,
  ) {
    if (req.user.id !== userId) {
      throw new ForbiddenException('Cannot view conflicts for a different user.');
    }
    return this.eventsService.listConflicts(userId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Fetch an event by id (includes invitees)' })
  @ApiParam({ name: 'id' })
  @ApiOkResponse({ description: 'Event' })
  findOne(@Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    return this.eventsService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update an event (partial updates supported)' })
  @ApiParam({ name: 'id' })
  @ApiBody({ type: UpdateEventDto })
  @ApiOkResponse({ description: 'Updated event' })
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateEventDto,
  ) {
    return this.eventsService.update(id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an event (only owner can delete)' })
  @ApiParam({ name: 'id' })
  @ApiNoContentResponse({ description: 'Deleted' })
  @ApiForbiddenResponse({ description: 'Not the owner' })
  async remove(@Req() req: any, @Param('id', new ParseUUIDPipe({ version: '4' })) id: string) {
    await this.eventsService.remove(id, req.user.id);
  }
}
