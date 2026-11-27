import { describe, expect, it } from 'vitest';
import { T0, alert, zones } from '../test/fakes';
import { alertStatus, upsertAlert } from './alerts';
import { applyMeasurements } from './applyMeasurements';
import { formatDuration, formatValue } from './format';

describe('applyMeasurements', () => {
  it('garde la mesure la plus récente de chaque capteur et le sort du silence', () => {
    const silent = zones.map((z) => ({ ...z, sensors: z.sensors.map((s) => ({ ...s, silent: true })) }));
    const next = applyMeasurements(silent, [
      { sensorId: 'TEMP-F1', timestamp: T0 + 10_000, value: 4.5 },
      { sensorId: 'TEMP-F1', timestamp: T0 + 5_000, value: 9 },
    ]);
    expect(next[0].sensors[0]).toMatchObject({ last: { timestamp: T0 + 10_000, value: 4.5 }, silent: false });
    expect(next[1].sensors[0].silent).toBe(true);
  });

  it('ignore une mesure plus ancienne que celle affichée', () => {
    const next = applyMeasurements(zones, [{ sensorId: 'TEMP-F1', timestamp: T0 - 1, value: 20 }]);
    expect(next[0].sensors[0].last).toEqual({ timestamp: T0, value: 3.2 });
  });
});

describe('alertes', () => {
  it('remplace une alerte déjà connue sans la dupliquer, la plus récente en tête', () => {
    const list = upsertAlert([alert(), alert({ id: 'a0', raisedAt: T0 - 1000 })], alert({ acknowledgedAt: T0 + 1 }));
    expect(list.map((a) => a.id)).toEqual(['a1', 'a0']);
    expect(alertStatus(list[0])).toBe('Acquittée');
  });

  it('donne le statut à partir des dates', () => {
    expect(alertStatus(alert())).toBe('Active');
    expect(alertStatus(alert({ acknowledgedAt: T0, resolvedAt: T0 + 1 }))).toBe('Résolue');
  });
});

describe('format', () => {
  it('écrit les valeurs dans leur unité', () => {
    expect(formatValue('TEMPERATURE', 3.25)).toMatch(/^3,[23]\s°C$/);
    expect(formatValue('DOCK_DOOR', 1)).toBe('Ouverte');
    expect(formatValue('CONVEYOR_COUNTER', 1)).toBe('1 palette');
    expect(formatValue('CONVEYOR_COUNTER', 12)).toBe('12 palettes');
  });

  it('écrit les durées', () => {
    expect(formatDuration(45_000)).toBe('45 s');
    expect(formatDuration(12 * 60_000)).toBe('12 min');
    expect(formatDuration(125 * 60_000)).toBe('2 h 05');
    expect(formatDuration(-5)).toBe('0 s');
  });
});

describe('débit', () => {
  it('écrit le débit horaire des convoyeurs', async () => {
    const { formatRate } = await import('./format');
    expect(formatRate(1133)).toMatch(/^1\s133 palettes\/h$/);
  });
});
