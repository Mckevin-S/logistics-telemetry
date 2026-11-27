import { testKit } from './test-kit';

const T0 = Date.parse('2026-11-27T10:00:00Z');

async function withAlert() {
  const kit = testKit(T0 + 3_600_000);
  await kit.ingestion.ingest([
    { sensorId: 'DOOR-Q2', timestamp: T0, value: 1 },
    { sensorId: 'DOOR-Q2', timestamp: T0 + 900_000, value: 1 },
  ]);
  return kit;
}

describe('AlertingService', () => {
  it('acquitte une alerte ouverte, sans la résoudre, et diffuse le changement', async () => {
    const kit = await withAlert();
    kit.clock.t = T0 + 3_700_000;

    const acknowledged = await kit.alerting.acknowledge('alert-1');

    expect(acknowledged.acknowledgedAt).toBe(T0 + 3_700_000);
    expect(acknowledged.resolvedAt).toBeUndefined();
    expect(await kit.alerting.list('ACKNOWLEDGED')).toHaveLength(1);
    expect(await kit.alerting.list('OPEN')).toHaveLength(1);
    expect(await kit.alerting.list('ACTIVE')).toHaveLength(0);
    expect(kit.live.events.at(-1)).toMatchObject({ type: 'alert', alert: { id: 'alert-1' } });
  });

  it("acquitter deux fois ne change pas l'heure d'acquittement ; une alerte résolue ne s'acquitte plus", async () => {
    const kit = await withAlert();
    const first = await kit.alerting.acknowledge('alert-1');
    kit.clock.t += 60_000;
    expect((await kit.alerting.acknowledge('alert-1')).acknowledgedAt).toBe(first.acknowledgedAt);

    await kit.ingestion.ingest([{ sensorId: 'DOOR-Q2', timestamp: T0 + 1_000_000, value: 0 }]);
    await expect(kit.alerting.acknowledge('alert-1')).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(kit.alerting.acknowledge('nope')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('refuse un statut inconnu', () => {
    const kit = testKit();
    expect(() => kit.alerting.list('PERDU')).toThrow('Le statut doit valoir ACTIVE, ACKNOWLEDGED, RESOLVED ou OPEN.');
  });

  it('modifie une règle et la détection utilise aussitôt le nouveau seuil', async () => {
    const kit = testKit(T0 + 3_600_000);
    await kit.ingestion.init();

    const updated = await kit.alerting.updateRule('COLD-TOO-WARM', {
      label: '  Froid dégradé ',
      threshold: 5,
      forSeconds: 60,
      severity: 'WARNING',
      enabled: true,
    });
    const result = await kit.ingestion.ingest([
      { sensorId: 'TEMP-F2', timestamp: T0, value: 6 },
      { sensorId: 'TEMP-F2', timestamp: T0 + 60_000, value: 6 },
    ]);

    expect(updated.label).toBe('Froid dégradé');
    expect(updated.zoneId).toBe('FROID');
    expect(result.alertsRaised).toBe(1);
    expect(kit.alerts.alerts[0]).toMatchObject({ ruleLabel: 'Froid dégradé', severity: 'WARNING' });
  });

  it('refuse une règle incohérente ou inconnue', async () => {
    const kit = testKit();
    await expect(
      kit.alerting.updateRule('COLD-TOO-WARM', { label: '', threshold: 5, forSeconds: -1, severity: 'URGENT' as never, enabled: 'oui' as never }),
    ).rejects.toMatchObject({
      errors: [
        'Le libellé doit contenir entre 1 et 80 caractères.',
        'La durée doit être un nombre entier de secondes entre 0 et 86 400.',
        'La gravité doit valoir WARNING ou CRITICAL.',
        "L'activation doit valoir true ou false.",
      ],
    });
    await expect(
      kit.alerting.updateRule('NOPE', { label: 'x', threshold: 1, forSeconds: 1, severity: 'WARNING', enabled: true }),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
