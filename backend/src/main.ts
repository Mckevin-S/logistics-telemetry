import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Pool } from 'pg';
import { InfluxMeasurementStore } from './adapters/influx/influx-measurement-store';
import { ProblemDetailsFilter } from './adapters/http/domain-error.filter';
import { INGESTION } from './adapters/http/tokens';
import { migrate } from './adapters/postgres/migrate';
import { PostgresAlertRepository, PostgresRuleRepository, PostgresSensorCatalog } from './adapters/postgres/postgres-repositories';
import { IngestionService } from './application/ingestion.service';
import { AppModule, type Adapters } from './app.module';
import {
  InMemoryAlertRepository,
  InMemoryMeasurementStore,
  InMemoryRuleRepository,
  InMemorySensorCatalog,
} from './adapters/memory/in-memory';
import { DEFAULT_RULES, SENSORS, ZONES } from './catalog';

const env = (name: string, fallback: string) => process.env[name] ?? fallback;

type Storage = Omit<Adapters, 'clock' | 'ids'>;

/** STORAGE=memory : démonstration sans base, tout est perdu à l'arrêt. */
function memoryStorage(): Storage {
  return {
    catalog: new InMemorySensorCatalog(ZONES, SENSORS),
    store: new InMemoryMeasurementStore(),
    rules: new InMemoryRuleRepository(DEFAULT_RULES.map((r) => ({ ...r }))),
    alerts: new InMemoryAlertRepository(),
  };
}

async function persistentStorage(): Promise<Storage> {
  const pool = new Pool({ connectionString: env('DATABASE_URL', 'postgres://telemetry:telemetry@localhost:5432/telemetry') });
  const applied = await migrate(pool, join(__dirname, '..', 'migrations'));
  if (applied.length > 0) console.log(`Migrations appliquées : ${applied.join(', ')}`);
  return {
    catalog: new PostgresSensorCatalog(pool),
    store: new InfluxMeasurementStore({
      url: env('INFLUX_URL', 'http://localhost:8086'),
      token: env('INFLUX_TOKEN', 'telemetry-dev-token'),
      org: env('INFLUX_ORG', 'entrepot'),
      bucket: env('INFLUX_BUCKET', 'telemetry'),
    }),
    rules: new PostgresRuleRepository(pool),
    alerts: new PostgresAlertRepository(pool),
  };
}

async function bootstrap() {
  const memory = env('STORAGE', 'persistent') === 'memory';
  const storage = memory ? memoryStorage() : await persistentStorage();
  if (memory) console.log('Stockage en mémoire : les données seront perdues à l\'arrêt.');

  const app = await NestFactory.create(AppModule.with({ ...storage, clock: { now: () => Date.now() }, ids: randomUUID }));
  app.useGlobalFilters(new ProblemDetailsFilter());
  app.enableShutdownHooks();

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder().setTitle('Télémétrie de flux logistiques').setVersion('1.0').build(),
  );
  SwaggerModule.setup('api/docs', app, document);

  await app.get<IngestionService>(INGESTION).init();
  const port = Number(env('PORT', '8080'));
  await app.listen(port);
  console.log(`API prête sur le port ${port}`);
}

bootstrap().catch((e) => {
  console.error(e);
  process.exit(1);
});
