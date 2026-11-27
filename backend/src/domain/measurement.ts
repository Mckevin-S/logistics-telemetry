import { Sensor, SensorKind } from './sensor';

/** Une mesure reçue d'un capteur. L'instant est en millisecondes depuis l'époque Unix. */
export interface Measurement {
  sensorId: string;
  timestamp: number;
  value: number;
}

/** Mesure brute, telle qu'envoyée par un capteur : rien n'est encore garanti. */
export interface RawMeasurement {
  sensorId?: unknown;
  timestamp?: unknown;
  value?: unknown;
}

export interface Rejection {
  index: number;
  reason: string;
}

/** Tolérance d'horloge : une mesure datée de plus d'une minute dans le futur est refusée. */
export const MAX_CLOCK_SKEW_MS = 60_000;
/** Une mesure de plus de 24 heures n'est plus acceptée en temps réel. */
export const MAX_AGE_MS = 24 * 3_600_000;

export const TEMPERATURE_RANGE = { min: -40, max: 60 } as const;
/** Un compteur de convoyeur transmet les palettes vues depuis son dernier message. */
export const MAX_PALLETS_PER_MESSAGE = 1_000;

function checkValue(kind: SensorKind, value: number): string | undefined {
  switch (kind) {
    case 'CONVEYOR_COUNTER':
      return Number.isInteger(value) && value >= 0 && value <= MAX_PALLETS_PER_MESSAGE
        ? undefined
        : `Un compteur de convoyeur transmet un nombre entier de palettes entre 0 et ${MAX_PALLETS_PER_MESSAGE}.`;
    case 'DOCK_DOOR':
      return value === 0 || value === 1 ? undefined : 'Une porte de quai transmet 1 (ouverte) ou 0 (fermée).';
    case 'TEMPERATURE':
      return value >= TEMPERATURE_RANGE.min && value <= TEMPERATURE_RANGE.max
        ? undefined
        : `Une température doit être comprise entre ${TEMPERATURE_RANGE.min} et ${TEMPERATURE_RANGE.max} °C.`;
  }
}

/**
 * Valide une mesure brute. Renvoie la mesure typée, ou la raison du refus, en français.
 */
export function validateMeasurement(
  raw: RawMeasurement,
  sensors: ReadonlyMap<string, Sensor>,
  now: number,
): { measurement: Measurement } | { reason: string } {
  if (typeof raw.sensorId !== 'string' || raw.sensorId.length === 0) {
    return { reason: "L'identifiant du capteur est obligatoire." };
  }
  const sensor = sensors.get(raw.sensorId);
  if (!sensor) return { reason: `Capteur inconnu : ${raw.sensorId}.` };

  const timestamp = typeof raw.timestamp === 'string' ? Date.parse(raw.timestamp) : raw.timestamp;
  if (typeof timestamp !== 'number' || !Number.isFinite(timestamp)) {
    return { reason: "L'horodatage est obligatoire (ISO 8601 ou millisecondes)." };
  }
  if (timestamp > now + MAX_CLOCK_SKEW_MS) return { reason: 'La mesure est datée dans le futur.' };
  if (timestamp < now - MAX_AGE_MS) return { reason: 'La mesure a plus de 24 heures.' };

  if (typeof raw.value !== 'number' || !Number.isFinite(raw.value)) {
    return { reason: 'La valeur doit être un nombre.' };
  }
  const invalid = checkValue(sensor.kind, raw.value);
  if (invalid) return { reason: invalid };

  return { measurement: { sensorId: sensor.id, timestamp, value: raw.value } };
}

/** Valide un lot : les mesures valides sont acceptées, les autres refusées une par une. */
export function validateBatch(raws: readonly RawMeasurement[], sensors: ReadonlyMap<string, Sensor>, now: number) {
  const accepted: Measurement[] = [];
  const rejected: Rejection[] = [];
  raws.forEach((raw, index) => {
    const result = validateMeasurement(raw ?? {}, sensors, now);
    if ('measurement' in result) accepted.push(result.measurement);
    else rejected.push({ index, reason: result.reason });
  });
  return { accepted, rejected };
}
