import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import {
  InMemoryAlertRepository,
  InMemoryMeasurementStore,
  InMemoryRuleRepository,
  InMemorySensorCatalog,
} from '../src/adapters/memory/in-memory';
import { ProblemDetailsFilter } from '../src/adapters/http/domain-error.filter';
import { AppModule } from '../src/app.module';
import { DEFAULT_RULES, SENSORS, ZONES } from '../src/catalog';

const NOW = Date.parse('2026-11-27T12:00:00Z');

describe('API HTTP (adaptateurs en mémoire)', () => {
  let app: INestApplication;
  let counter = 0;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [
        AppModule.with({
          catalog: new InMemorySensorCatalog(ZONES, SENSORS),
          store: new InMemoryMeasurementStore(),
          rules: new InMemoryRuleRepository(DEFAULT_RULES.map((r) => ({ ...r }))),
          alerts: new InMemoryAlertRepository(),
          clock: { now: () => NOW },
          ids: () => `alert-${++counter}`,
        }),
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new ProblemDetailsFilter());
    await app.init();
  });

  afterEach(() => app.close());

  it('reçoit un lot de mesures, en liste ou dans un objet, et détaille les refus', async () => {
    const response = await request(app.getHttpServer())
      .post('/api/measurements')
      .send({
        measurements: [
          { sensorId: 'TEMP-F1', timestamp: '2026-11-27T11:59:00Z', value: 3.2 },
          { sensorId: 'INCONNU', timestamp: NOW, value: 1 },
        ],
      })
      .expect(202);

    expect(response.body).toEqual({
      accepted: 1,
      rejected: [{ index: 1, reason: 'Capteur inconnu : INCONNU.' }],
      alertsRaised: 0,
      alertsResolved: 0,
    });
    await request(app.getHttpServer()).post('/api/measurements').send([{ sensorId: 'CONV-P1', timestamp: NOW, value: 4 }]).expect(202);
  });

  it('donne la vue des zones avec la dernière valeur des capteurs', async () => {
    await request(app.getHttpServer()).post('/api/measurements').send([{ sensorId: 'TEMP-F1', timestamp: NOW - 5_000, value: 3.2 }]);

    const zones = (await request(app.getHttpServer()).get('/api/zones').expect(200)).body;

    expect(zones.map((z: { id: string }) => z.id)).toEqual(['RECEPTION', 'STOCKAGE', 'FROID', 'PREPARATION', 'EXPEDITION']);
    const f1 = zones[2].sensors.find((s: { id: string }) => s.id === 'TEMP-F1');
    expect(f1).toMatchObject({ unit: '°C', silent: false, last: { value: 3.2 } });
  });

  it("déclenche une alerte, la liste, l'acquitte, puis refuse de l'acquitter une fois résolue", async () => {
    const server = app.getHttpServer();
    await request(server).post('/api/measurements').send([
      { sensorId: 'CONV-E1', timestamp: NOW - 200_000, value: 0 },
      { sensorId: 'CONV-E1', timestamp: NOW - 60_000, value: 0 },
    ]);

    const open = (await request(server).get('/api/alerts?status=OPEN').expect(200)).body;
    expect(open).toHaveLength(1);
    expect(open[0]).toMatchObject({ ruleLabel: "Convoyeur à l'arrêt", sensorId: 'CONV-E1', severity: 'WARNING' });

    const ack = (await request(server).post(`/api/alerts/${open[0].id}/acknowledge`).expect(200)).body;
    expect(ack.acknowledgedAt).toBe(NOW);

    await request(server).post('/api/measurements').send([{ sensorId: 'CONV-E1', timestamp: NOW - 30_000, value: 5 }]);
    const conflict = await request(server).post(`/api/alerts/${open[0].id}/acknowledge`).expect(409);
    expect(conflict.body.errors).toEqual(['Cette alerte est déjà résolue.']);
    expect(conflict.headers['content-type']).toContain('application/problem+json');
  });

  it("règle une règle d'alerte et refuse une saisie incohérente", async () => {
    const server = app.getHttpServer();
    const ok = await request(server)
      .put('/api/rules/DOOR-LEFT-OPEN')
      .send({ label: 'Porte ouverte', threshold: 1, forSeconds: 600, severity: 'CRITICAL', enabled: true })
      .expect(200);
    expect(ok.body).toMatchObject({ forSeconds: 600, severity: 'CRITICAL', kind: 'DOCK_DOOR' });

    const bad = await request(server).put('/api/rules/DOOR-LEFT-OPEN').send({ label: 'x', threshold: 1, forSeconds: 1.5 }).expect(400);
    expect(bad.body.errors).toContain('La durée doit être un nombre entier de secondes entre 0 et 86 400.');
  });

  it('renvoie des erreurs claires : corps illisible, capteur inconnu, période invalide, route inconnue', async () => {
    const server = app.getHttpServer();
    expect((await request(server).post('/api/measurements').send({ foo: 1 }).expect(400)).body.errors).toEqual([
      'Le corps doit être une liste de mesures, ou un objet { "measurements": [...] }.',
    ]);
    await request(server).get('/api/sensors/NOPE').expect(404);
    expect((await request(server).get('/api/sensors/TEMP-F1/history?range=3h').expect(400)).body.errors).toEqual([
      'La période doit valoir 1h, 6h ou 24h.',
    ]);
    await request(server).get('/api/alerts?status=PERDU').expect(400);
    await request(server).get('/api/inexistant').expect(404);
  });

  it('donne les débits de la dernière heure et le capteur avec son unité', async () => {
    const server = app.getHttpServer();
    await request(server).post('/api/measurements').send([{ sensorId: 'CONV-R1', timestamp: NOW - 600_000, value: 30 }]);
    const flows = (await request(server).get('/api/flows').expect(200)).body;
    expect(flows.conveyors.find((c: { sensorId: string }) => c.sensorId === 'CONV-R1')).toMatchObject({ pallets: 30, palletsPerHour: 30 });
    expect((await request(server).get('/api/sensors/CONV-R1').expect(200)).body).toMatchObject({ unit: 'palettes' });
    expect((await request(server).get('/api/health').expect(200)).body).toEqual({ status: 'UP' });
  });
});
