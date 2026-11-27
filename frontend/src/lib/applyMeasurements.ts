import type { Measurement, ZoneOverview } from '../api/types';

/** Applique un lot reçu en direct : chaque capteur garde sa mesure la plus récente et n'est plus muet. */
export function applyMeasurements(zones: ZoneOverview[], measurements: Measurement[]): ZoneOverview[] {
  const latest = new Map<string, Measurement>();
  for (const m of measurements) {
    const current = latest.get(m.sensorId);
    if (!current || m.timestamp >= current.timestamp) latest.set(m.sensorId, m);
  }
  return zones.map((zone) => ({
    ...zone,
    sensors: zone.sensors.map((s) => {
      const m = latest.get(s.id);
      if (!m || (s.last && s.last.timestamp > m.timestamp)) return s;
      return { ...s, last: { timestamp: m.timestamp, value: m.value }, silent: false };
    }),
  }));
}
