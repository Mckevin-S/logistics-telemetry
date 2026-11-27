import { SensorKind } from './sensor';

/** Fenêtres d'agrégation proposées pour l'historique. */
export const WINDOWS = ['1m', '5m', '15m', '1h'] as const;
export type AggregationWindow = (typeof WINDOWS)[number];

export const WINDOW_MS: Record<AggregationWindow, number> = {
  '1m': 60_000,
  '5m': 300_000,
  '15m': 900_000,
  '1h': 3_600_000,
};

/**
 * Agrégat naturel de chaque type de capteur sur une fenêtre :
 * - un compteur s'additionne (palettes passées pendant la fenêtre) ;
 * - une température se moyenne ;
 * - une porte prend son maximum (ouverte au moins une fois pendant la fenêtre).
 */
export const AGGREGATE: Record<SensorKind, 'sum' | 'mean' | 'max'> = {
  CONVEYOR_COUNTER: 'sum',
  TEMPERATURE: 'mean',
  DOCK_DOOR: 'max',
};

export interface Point {
  timestamp: number;
  value: number;
}

/**
 * Agrège des points par fenêtres alignées sur l'époque Unix (même convention qu'InfluxDB `aggregateWindow`).
 * Chaque fenêtre est datée par sa fin ; les fenêtres sans point sont omises.
 */
export function aggregate(points: readonly Point[], kind: SensorKind, window: AggregationWindow): Point[] {
  const size = WINDOW_MS[window];
  const buckets = new Map<number, number[]>();
  for (const p of points) {
    const end = Math.floor(p.timestamp / size) * size + size;
    const bucket = buckets.get(end) ?? [];
    bucket.push(p.value);
    buckets.set(end, bucket);
  }
  const fn = AGGREGATE[kind];
  return [...buckets.entries()]
    .sort(([a], [b]) => a - b)
    .map(([timestamp, values]) => ({ timestamp, value: reduce(values, fn) }));
}

function reduce(values: number[], fn: 'sum' | 'mean' | 'max'): number {
  const sum = values.reduce((acc, v) => acc + v, 0);
  if (fn === 'sum') return sum;
  if (fn === 'max') return Math.max(...values);
  return Math.round((sum / values.length) * 100) / 100;
}

/** Débit d'un convoyeur en palettes par heure, à partir des palettes comptées sur une durée. */
export function palletsPerHour(pallets: number, durationMs: number): number {
  if (durationMs <= 0) return 0;
  return Math.round((pallets * 3_600_000) / durationMs);
}
