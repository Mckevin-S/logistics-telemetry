import fc from 'fast-check';
import { aggregate, palletsPerHour } from './aggregation';

const T0 = Date.parse('2026-11-27T10:00:00Z');

describe('aggregate', () => {
  const points = [
    { timestamp: T0 + 10_000, value: 4 },
    { timestamp: T0 + 50_000, value: 6 },
    { timestamp: T0 + 70_000, value: 3 },
    { timestamp: T0 + 200_000, value: 1 },
  ];

  it('additionne les palettes par fenêtre, datée par sa fin, sans fenêtre vide', () => {
    expect(aggregate(points, 'CONVEYOR_COUNTER', '1m')).toEqual([
      { timestamp: T0 + 60_000, value: 10 },
      { timestamp: T0 + 120_000, value: 3 },
      { timestamp: T0 + 240_000, value: 1 },
    ]);
  });

  it('moyenne les températures et garde le maximum pour les portes', () => {
    expect(aggregate(points, 'TEMPERATURE', '5m')).toEqual([{ timestamp: T0 + 300_000, value: 3.5 }]);
    expect(aggregate(points, 'DOCK_DOOR', '15m')).toEqual([{ timestamp: T0 + 900_000, value: 6 }]);
    expect(aggregate([], 'TEMPERATURE', '1h')).toEqual([]);
  });

  it('conserve le total des palettes, quelle que soit la fenêtre', () => {
    fc.assert(
      fc.property(
        fc.array(fc.record({ timestamp: fc.integer({ min: T0, max: T0 + 86_400_000 }), value: fc.nat(50) })),
        fc.constantFrom('1m' as const, '5m' as const, '15m' as const, '1h' as const),
        (raw, window) => {
          const total = raw.reduce((a, p) => a + p.value, 0);
          const buckets = aggregate(raw, 'CONVEYOR_COUNTER', window);
          expect(buckets.reduce((a, p) => a + p.value, 0)).toBe(total);
          buckets.forEach((b, i) => i > 0 && expect(b.timestamp).toBeGreaterThan(buckets[i - 1].timestamp));
        },
      ),
    );
  });
});

describe('palletsPerHour', () => {
  it('ramène un comptage à un débit horaire', () => {
    expect(palletsPerHour(30, 15 * 60_000)).toBe(120);
    expect(palletsPerHour(5, 0)).toBe(0);
  });
});
