import { testKit } from './test-kit';

const NOW = Date.parse('2026-11-27T12:00:00Z');

describe('MonitoringService', () => {
  it('donne la dernière valeur de chaque capteur, zone par zone, et repère les capteurs muets', async () => {
    const kit = testKit(NOW);
    await kit.ingestion.ingest([
      { sensorId: 'TEMP-F1', timestamp: NOW - 120_000, value: 3.1 },
      { sensorId: 'TEMP-F1', timestamp: NOW - 10_000, value: 3.4 },
      { sensorId: 'TEMP-F2', timestamp: NOW - 61_000, value: 2.9 },
    ]);

    const froid = (await kit.monitoring.overview()).find((z) => z.id === 'FROID')!;

    expect(froid.name).toBe('Chambre froide');
    expect(froid.sensors.map((s) => [s.id, s.last?.value, s.silent, s.unit])).toEqual([
      ['TEMP-F1', 3.4, false, '°C'],
      ['TEMP-F2', 2.9, true, '°C'],
    ]);
  });

  it('calcule le débit horaire des convoyeurs, les portes ouvertes et les alertes ouvertes', async () => {
    const kit = testKit(NOW);
    const counts = Array.from({ length: 12 }, (_, i) => ({ sensorId: 'CONV-P1', timestamp: NOW - (i + 1) * 300_000 + 1, value: 10 }));
    await kit.ingestion.ingest([
      ...counts,
      { sensorId: 'CONV-P1', timestamp: NOW - 2 * 3_600_000, value: 500 },
      { sensorId: 'DOOR-Q1', timestamp: NOW - 5_000, value: 1 },
      { sensorId: 'DOOR-Q2', timestamp: NOW - 5_000, value: 0 },
    ]);

    const flows = await kit.monitoring.flows(60);

    expect(flows.conveyors.find((c) => c.sensorId === 'CONV-P1')).toMatchObject({ pallets: 120, palletsPerHour: 120 });
    expect(flows.conveyors.find((c) => c.sensorId === 'CONV-E1')).toMatchObject({ pallets: 0, palletsPerHour: 0 });
    expect(flows.totalPalletsPerHour).toBe(120);
    expect(flows.doorsOpen).toBe(1);
  });

  it("donne l'historique agrégé d'un capteur et refuse une période ou une fenêtre inconnue", async () => {
    const kit = testKit(NOW);
    await kit.ingestion.ingest([
      { sensorId: 'CONV-R1', timestamp: NOW - 50 * 60_000, value: 4 },
      { sensorId: 'CONV-R1', timestamp: NOW - 49 * 60_000, value: 6 },
    ]);

    const history = await kit.monitoring.history('CONV-R1', '1h', '15m');
    expect(history).toEqual([{ timestamp: Date.parse('2026-11-27T11:15:00Z'), value: 10 }]);

    await expect(kit.monitoring.history('CONV-R1', '2h', '15m')).rejects.toMatchObject({ errors: ['La période doit valoir 1h, 6h ou 24h.'] });
    await expect(kit.monitoring.history('CONV-R1', '1h', '10m')).rejects.toMatchObject({ code: 'INVALID' });
    await expect(kit.monitoring.history('NOPE', '1h', '5m')).rejects.toMatchObject({ code: 'NOT_FOUND', errors: ['Capteur introuvable : NOPE.'] });
  });
});
