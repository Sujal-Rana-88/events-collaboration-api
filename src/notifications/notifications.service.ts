import { Injectable } from '@nestjs/common';
import { NotificationsGateway } from './notifications.gateway';

@Injectable()
export class NotificationsService {
  constructor(private readonly gateway: NotificationsGateway) {}

  mergeCompleted(userId: string, payload: unknown) {
    this.gateway.emitMergeCompleted(userId, payload);
  }
}

