import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventEntity } from './event.entity';
import { EventsController } from './events.controller';
import { EventsService } from './events.service';
import { UserEntity } from '../users/user.entity';
import { AuditLogEntity } from '../audit-logs/audit-log.entity';
import { MergeWorker } from './merge.worker';
import { SummaryWorker } from './summary.worker';
import { BatchWorker } from './batch.worker';
import { ConflictSuggestionsWorker } from './conflict-suggestions.worker';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [TypeOrmModule.forFeature([EventEntity, UserEntity, AuditLogEntity]), NotificationsModule],
  controllers: [EventsController],
  providers: [EventsService, MergeWorker, SummaryWorker, BatchWorker, ConflictSuggestionsWorker],
  exports: [EventsService],
})
export class EventsModule {}
