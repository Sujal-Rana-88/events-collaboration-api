import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserEntity } from '../users/user.entity';

type JwtLikePayload = { sub?: string; email?: string };

@WebSocketGateway({
  cors: { origin: true, credentials: true },
})
export class NotificationsGateway implements OnGatewayInit, OnGatewayConnection {
  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwtService: JwtService,
    @InjectRepository(UserEntity) private readonly usersRepo: Repository<UserEntity>,
  ) {}

  afterInit() {}

  async handleConnection(client: Socket) {
    const token = this.extractBearerToken(client);
    if (!token) {
      client.disconnect(true);
      return;
    }

    try {
      const payload = (await this.jwtService.verifyAsync(token)) as JwtLikePayload;
      const userId = payload.sub;
      if (!userId) {
        client.disconnect(true);
        return;
      }

      const userExists = await this.usersRepo.exist({ where: { id: userId } });
      if (!userExists) {
        client.disconnect(true);
        return;
      }

      await client.join(this.userRoom(userId));
      client.data.userId = userId;
    } catch {
      client.disconnect(true);
    }
  }

  emitMergeCompleted(userId: string, payload: unknown) {
    this.server.to(this.userRoom(userId)).emit('merge.completed', payload);
  }

  // Optional: a ping endpoint for quick testing
  @SubscribeMessage('ping')
  ping(@MessageBody() _body: any, @ConnectedSocket() client: Socket) {
    return { ok: true, userId: client.data.userId ?? null };
  }

  private userRoom(userId: string) {
    return `user:${userId}`;
  }

  private extractBearerToken(client: Socket): string | null {
    const authHeader = client.handshake.headers?.authorization;
    if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
      return authHeader.slice('bearer '.length).trim();
    }

    const authToken = (client.handshake.auth as any)?.token;
    if (typeof authToken === 'string' && authToken.length > 0) return authToken;

    const queryToken = client.handshake.query?.token;
    if (typeof queryToken === 'string' && queryToken.length > 0) return queryToken;

    return null;
  }
}

