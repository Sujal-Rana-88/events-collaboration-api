import { newDb } from 'pg-mem';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { AuditLogEntity } from '../audit-logs/audit-log.entity';
import { EventEntity } from '../events/event.entity';
import { UserEntity } from '../users/user.entity';
import { DataType } from 'pg-mem';

export async function createPgMemDataSource(): Promise<DataSource> {
  const db = newDb({ autoCreateForeignKeyIndices: true });

  // Some libraries query these functions; pg-mem needs them registered.
  db.public.registerFunction({
    name: 'current_database',
    args: [],
    returns: DataType.text,
    implementation: () => 'test',
  });
  db.public.registerFunction({
    name: 'version',
    args: [],
    returns: DataType.text,
    implementation: () => 'pg-mem',
  });
  db.public.registerFunction({
    name: 'uuid_generate_v4',
    args: [],
    returns: DataType.uuid,
    impure: true,
    implementation: () => randomUUID(),
  });
  db.public.registerFunction({
    name: 'gen_random_uuid',
    args: [],
    returns: DataType.uuid,
    impure: true,
    implementation: () => randomUUID(),
  });

  const dataSource = db.adapters.createTypeormDataSource({
    type: 'postgres',
    entities: [UserEntity, EventEntity, AuditLogEntity],
    synchronize: true,
    uuidExtension: 'pgcrypto',
  });

  await dataSource.initialize();
  return dataSource;
}
