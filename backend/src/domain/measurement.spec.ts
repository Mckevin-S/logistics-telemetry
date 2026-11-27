import { MAX_AGE_MS, validateBatch, validateMeasurement } from './measurement';
import { sensorMap } from './fixtures';

const NOW = Date.parse('2026-11-27T10:00:00Z');

describe('validateMeasurement', () => {
  it('accepte une mesure valide, datée en ISO 8601 ou en millisecondes', () => {
    expect(validateMeasurement({ sensorId: 'TEMP-F1', timestamp: '2026-11-27T09:59:00Z', value: 3.5 }, sensorMap, NOW)).toEqual({
      measurement: { sensorId: 'TEMP-F1', timestamp: NOW - 60_000, value: 3.5 },
    });
    expect(validateMeasurement({ sensorId: 'CONV-R1', timestamp: NOW, value: 12 }, sensorMap, NOW)).toEqual({
      measurement: { sensorId: 'CONV-R1', timestamp: NOW, value: 12 },
    });
  });

  it.each([
    [{ timestamp: NOW, value: 1 }, "L'identifiant du capteur est obligatoire."],
    [{ sensorId: 'X-9', timestamp: NOW, value: 1 }, 'Capteur inconnu : X-9.'],
    [{ sensorId: 'TEMP-F1', value: 1 }, "L'horodatage est obligatoire (ISO 8601 ou millisecondes)."],
    [{ sensorId: 'TEMP-F1', timestamp: 'hier', value: 1 }, "L'horodatage est obligatoire (ISO 8601 ou millisecondes)."],
    [{ sensorId: 'TEMP-F1', timestamp: NOW + 60_001, value: 1 }, 'La mesure est datée dans le futur.'],
    [{ sensorId: 'TEMP-F1', timestamp: NOW - MAX_AGE_MS - 1, value: 1 }, 'La mesure a plus de 24 heures.'],
    [{ sensorId: 'TEMP-F1', timestamp: NOW, value: '4' }, 'La valeur doit être un nombre.'],
    [{ sensorId: 'TEMP-F1', timestamp: NOW, value: 61 }, 'Une température doit être comprise entre -40 et 60 °C.'],
    [{ sensorId: 'DOOR-Q1', timestamp: NOW, value: 0.5 }, 'Une porte de quai transmet 1 (ouverte) ou 0 (fermée).'],
    [{ sensorId: 'CONV-R1', timestamp: NOW, value: -1 }, 'Un compteur de convoyeur transmet un nombre entier de palettes entre 0 et 1000.'],
    [{ sensorId: 'CONV-R1', timestamp: NOW, value: 2.5 }, 'Un compteur de convoyeur transmet un nombre entier de palettes entre 0 et 1000.'],
  ])('refuse %o : %s', (raw, reason) => {
    expect(validateMeasurement(raw, sensorMap, NOW)).toEqual({ reason });
  });

  it('accepte les valeurs limites', () => {
    const ok = (sensorId: string, value: number, timestamp = NOW) =>
      'measurement' in validateMeasurement({ sensorId, timestamp, value }, sensorMap, NOW);
    expect(ok('TEMP-F1', -40)).toBe(true);
    expect(ok('TEMP-F1', 60)).toBe(true);
    expect(ok('CONV-R1', 0)).toBe(true);
    expect(ok('CONV-R1', 1000)).toBe(true);
    expect(ok('CONV-R1', 1001)).toBe(false);
    expect(ok('DOOR-Q1', 1)).toBe(true);
    expect(ok('TEMP-F1', 4, NOW + 60_000)).toBe(true);
    expect(ok('TEMP-F1', 4, NOW - MAX_AGE_MS)).toBe(true);
  });
});

describe('validateBatch', () => {
  it('accepte les mesures valides et refuse les autres, une par une, avec leur position', () => {
    const result = validateBatch(
      [
        { sensorId: 'TEMP-F1', timestamp: NOW, value: 4 },
        { sensorId: 'TEMP-F1', timestamp: NOW, value: 99 },
        null as never,
        { sensorId: 'DOOR-Q1', timestamp: NOW, value: 1 },
      ],
      sensorMap,
      NOW,
    );
    expect(result.accepted).toHaveLength(2);
    expect(result.rejected).toEqual([
      { index: 1, reason: 'Une température doit être comprise entre -40 et 60 °C.' },
      { index: 2, reason: "L'identifiant du capteur est obligatoire." },
    ]);
  });
});
