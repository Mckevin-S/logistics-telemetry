import { join } from 'node:path';
import { PostgreSqlContainer, StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { Pool } from 'pg';
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';
import { InfluxMeasurementStore } from '../src/adapters/influx/influx-measurement-store';
import { migrate } from '../src/adapters/postgres/migrate';
import { PostgresAlertRepository, PostgresRuleRepository, PostgresSensorCatalog } from '../src/adapters/postgres/postgres-repositories';
import { DEFAULT_RULES, SENSORS, ZONES } from '../src/catalog';
import { alertRepositoryContract, measurementStoreContract } from './contracts';

let postgres: StartedPostgreSqlContainer;
let influx: StartedTestContainer;
let pool: Pool;
const stores: InfluxMeasurementStore[] = [];

beforeAll(async () => {
  [postgres, influx] = await Promise.all([
    new PostgreSqlContainer('postgres:16-alpine').start(),
    new GenericContainer('influxdb:2.7-alpine')
      .withEnvironment({
        DOCKER_INFLUXDB_INIT_MODE: 'setup',
        DOCKER_INFLUXDB_INIT_USERNAME: 'admin',
        DOCKER_INFLUXDB_INIT_PASSWORD: 'admin-password',
        DOCKER_INFLUXDB_INIT_ORG: 'entrepot',
        DOCKER_INFLUXDB_INIT_BUCKET: 'telemetry',
        DOCKER_INFLUXDB_INIT_ADMIN_TOKEN: 'test-token',
      })
      .withExposedPorts(8086)
      .withWaitStrategy(Wait.forHttp('/health', 8086).forStatusCode(200))
      .start(),
  ]);
  pool = new Pool({ connectionString: postgres.getConnectionUri() });
  await migrate(pool, join(__dirname, '..', 'migrations'));
});

afterAll(async () => {
  await Promise.all(stores.map((s) => s.close()));
  await pool?.end();
  await Promise.all([postgres?.stop(), influx?.stop()]);
});

describe('PostgreSQL', () => {
  it('applique les migrations une seule fois', async () => {
    expect(await migrate(pool, join(__dirname, '..', 'migrations'))).toEqual([]);
  });

  it("charge l'entrepôt de démonstration, identique au catalogue du code", async () => {
    const catalog = new PostgresSensorCatalog(pool);
    expect(await catalog.zones()).toEqual(ZONES);
    expect(await catalog.sensors()).toEqual([...SENSORS].sort((a, b) => a.id.localeCompare(b.id)));
    expect(await new PostgresRuleRepository(pool).all()).toEqual([...DEFAULT_RULES].sort((a, b) => a.id.localeCompare(b.id)));
  });

  it('enregistre le réglage d’une règle', async () => {
    const rules = new PostgresRuleRepository(pool);
    const rule = (await rules.all()).find((r) => r.id === 'DOOR-LEFT-OPEN')!;
    await rules.save({ ...rule, forSeconds: 600, severity: 'CRITICAL' });
    expect((await rules.all()).find((r) => r.id === 'DOOR-LEFT-OPEN')).toMatchObject({ forSeconds: 600, severity: 'CRITICAL' });
    await rules.save(rule);
  });

  it('refuse deux alertes ouvertes pour le même couple (règle, capteur)', async () => {
    const repo = new PostgresAlertRepository(pool);
    const base = {
      ruleId: 'COLD-TOO-WARM', ruleLabel: 'x', severity: 'CRITICAL' as const, sensorId: 'TEMP-F2', sensorName: 'x',
      zoneId: 'FROID', conditionSince: Date.now(), raisedAt: Date.now(), raisedValue: 9,
    };
    await repo.insert({ ...base, id: 'dup-1' });
    await expect(repo.insert({ ...base, id: 'dup-2' })).rejects.toThrow(/alert_one_open_per_rule_and_sensor/);
  });
});

alertRepositoryContract('PostgreSQL', async () => {
  // Base partagée avec les tests précédents : le contrat part d'une table vide
  await pool.query('delete from alert');
  return new PostgresAlertRepository(pool);
});

measurementStoreContract('InfluxDB', async () => {
  const store = new InfluxMeasurementStore({
    url: `http://${influx.getHost()}:${influx.getMappedPort(8086)}`,
    token: 'test-token',
    org: 'entrepot',
    bucket: 'telemetry',
  });
  stores.push(store);
  return store;
});
