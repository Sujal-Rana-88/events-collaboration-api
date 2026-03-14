import 'dotenv/config';
import 'reflect-metadata';

process.env.WORKERS_ENABLED ??= 'false';
process.env.SWAGGER_ENABLED ??= 'false';

// Ensure non-optional modules load during doc generation.
// This requires Postgres/Redis to be reachable (e.g., via docker-compose ports).
process.env.DATABASE_URL ??= 'postgres://postgres:postgres@localhost:5432/liveiq';
process.env.REDIS_URL ??= 'redis://localhost:6379';
process.env.JWT_SECRET ??= 'dev_secret_change_me';

import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { writeFileSync } from 'fs';
import { join } from 'path';
import { dump } from 'js-yaml';
import { AppModule } from '../src/app.module';

async function generate() {
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.init();

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Event Collaboration API')
    .setDescription('NestJS backend for the Event Collaboration')
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);

  const jsonPath = join(process.cwd(), 'openapi.json');
  const yamlPath = join(process.cwd(), 'openapi.yaml');

  writeFileSync(jsonPath, JSON.stringify(document, null, 2));
  writeFileSync(yamlPath, dump(document, { noRefs: true }));

  await app.close();
  // eslint-disable-next-line no-console
  console.log(`Wrote ${yamlPath}`);
  process.exit(0);
}

generate().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});
