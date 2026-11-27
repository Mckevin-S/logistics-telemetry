import { DomainError } from '../domain/errors';
import { testKit } from './test-kit';

const T0 = Date.parse('2026-11-27T10:00:00Z');
const cold = (seconds: number, value: number) => ({ sensorId: 'TEMP-F1', timestamp: T0 + seconds * 1000, value });

describe('IngestionService', () => {
  it('écrit les mesures valides, refuse les autres et diffuse le lot en temps réel', async () => {
    const kit = testKit(T0 + 3_600_000);
    const result = await kit.ingestion.ingest([cold(0, 3), { sensorId: 'TEMP-F1', timestamp: T0, value: 90 }, { sensorId: 'CONV-P1', timestamp: T0, value: 7 }]);

    expect(result).toEqual({
      accepted: 2,
      rejected: [{ index: 1, reason: 'Une température doit être comprise entre -40 et 60 °C.' }],
      alertsRaised: 0,
      alertsResolved: 0,
    });
    expect(kit.store.points.map((p) => [p.sensorId, p.kind, p.zoneId])).toEqual([
      ['TEMP-F1', 'TEMPERATURE', 'FROID'],
      ['CONV-P1', 'CONVEYOR_COUNTER', 'PREPARATION'],
    ]);
    expect(kit.live.events[0]).toMatchObject({ type: 'measurements' });
  });

  it('enregistre, diffuse puis résout une alerte de chambre froide', async () => {
    const kit = testKit(T0 + 3_600_000);
    await kit.ingestion.ingest([cold(0, 9), cold(150, 9.5)]);
    const raised = await kit.ingestion.ingest([cold(300, 10)]);

    expect(raised.alertsRaised).toBe(1);
    expect(kit.alerts.alerts[0]).toMatchObject({
      id: 'alert-1',
      ruleId: 'COLD-TOO-WARM',
      ruleLabel: 'Chambre froide trop chaude',
      severity: 'CRITICAL',
      sensorName: 'Chambre froide 1',
      zoneId: 'FROID',
      conditionSince: T0,
      raisedAt: T0 + 300_000,
      raisedValue: 10,
    });

    const resolved = await kit.ingestion.ingest([cold(420, 6)]);
    expect(resolved.alertsResolved).toBe(1);
    expect(kit.alerts.alerts[0].resolvedAt).toBe(T0 + 420_000);
    expect(kit.live.events.filter((e) => e.type === 'alert')).toHaveLength(2);
  });

  it("ne lève pas d'alerte de chambre froide pour la température du stockage ambiant", async () => {
    const kit = testKit(T0 + 3_600_000);
    const result = await kit.ingestion.ingest([
      { sensorId: 'TEMP-S1', timestamp: T0, value: 18 },
      { sensorId: 'TEMP-S1', timestamp: T0 + 900_000, value: 18 },
    ]);
    expect(result.alertsRaised).toBe(0);
  });

  it('refuse un lot vide ou trop gros', async () => {
    const kit = testKit();
    await expect(kit.ingestion.ingest([])).rejects.toEqual(new DomainError('INVALID', ['Le lot ne contient aucune mesure.']));
    await expect(kit.ingestion.ingest(Array.from({ length: 1001 }, () => cold(0, 3)))).rejects.toMatchObject({
      errors: ['Un lot contient au plus 1000 mesures.'],
    });
  });

  it("traite les lots dans l'ordre de réception, même envoyés simultanément", async () => {
    const kit = testKit(T0 + 3_600_000);
    const results = await Promise.all([kit.ingestion.ingest([cold(0, 9)]), kit.ingestion.ingest([cold(300, 9)]), kit.ingestion.ingest([cold(360, 5)])]);
    expect(results.map((r) => [r.alertsRaised, r.alertsResolved])).toEqual([[0, 0], [1, 0], [0, 1]]);
  });

  it('reprend une alerte restée ouverte au redémarrage : elle se résout sans être déclenchée à nouveau', async () => {
    const kit = testKit(T0 + 3_600_000);
    await kit.ingestion.ingest([cold(0, 9), cold(300, 9)]);

    const restarted = testKit(T0 + 3_600_000);
    restarted.alerts.alerts.push(...kit.alerts.alerts);
    await restarted.ingestion.init();
    const again = await restarted.ingestion.ingest([cold(600, 9)]);
    const back = await restarted.ingestion.ingest([cold(660, 4)]);

    expect(again.alertsRaised).toBe(0);
    expect(back.alertsResolved).toBe(1);
  });
});
