import { Module } from '@nestjs/common';
import { CacheModule } from '@nestjs/cache-manager';
import { TypeOrmModule } from '@nestjs/typeorm';
import { redisStore } from 'cache-manager-redis-store';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { EventsModule } from './events/events.module';
import { UsersModule } from './users/users.module';
import { AuditLogsModule } from './audit-logs/audit-logs.module';
import { BullmqModule } from './queues/bullmq.module';
import { AuthModule } from './auth/auth.module';
import { APP_GUARD } from '@nestjs/core';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { ThrottlerModule } from '@nestjs/throttler';
import { UserOrIpThrottlerGuard } from './throttling/user-or-ip-throttler.guard';

@Module({
  imports: [
    ThrottlerModule.forRoot([{ ttl: 1, limit: 30 }]),
    CacheModule.registerAsync({
      isGlobal: true,
      useFactory: async () => ({
        ...(process.env.REDIS_URL
          ? {
              store: await redisStore({
                url: process.env.REDIS_URL,
              }),
            }
          : {}),
      }),
    }),
    BullmqModule.forRoot(),
    ...(process.env.DATABASE_URL
      ? [
          TypeOrmModule.forRoot({
            type: 'postgres',
            url: process.env.DATABASE_URL,
            autoLoadEntities: true,
            synchronize: process.env.NODE_ENV !== 'production',
          }),
          AuthModule,
          UsersModule,
          EventsModule,
          AuditLogsModule,
        ]
      : []),
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: UserOrIpThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
  ],
})
export class AppModule {}
