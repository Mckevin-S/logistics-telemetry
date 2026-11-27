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
import { AppModule } from './app.module';

const env = (name: string, fallback: string) => process.env[name] ?? fallback;

async function bootstrap() {
  const pool = new Pool({ connectionString: env('DATABASE_URL', 'postgres://telemetry:telemetry@localhost:5432/telemetry') });
  const applied = await migrate(pool, join(__dirname, '..', 'migrations'));
  if (applied.length > 0) console.log(`Migrations appliquées : ${applied.join(', ')}`);

  const store = new InfluxMeasurementStore({
    url: env('INFLUX_URL', 'http://localhost:8086'),
    token: env('INFLUX_TOKEN', 'telemetry-dev-token'),
    org: env('INFLUX_ORG', 'entrepot'),
    bucket: env('INFLUX_BUCKET', 'telemetry'),
  });

  const app = await NestFactory.create(
    AppModule.with({
      catalog: new PostgresSensorCatalog(pool),
      store,
      rules: new PostgresRuleRepository(pool),
      alerts: new PostgresAlertRepository(pool),
      clock: { now: () => Date.now() },
      ids: randomUUID,
    }),
  );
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
