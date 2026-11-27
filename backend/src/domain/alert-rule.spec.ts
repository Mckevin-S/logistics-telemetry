import { appliesTo, conditionHolds, validateRule } from './alert-rule';

describe('conditionHolds', () => {
  it('compare strictement au seuil', () => {
    expect(conditionHolds({ comparator: 'ABOVE', threshold: 8 }, 8)).toBe(false);
    expect(conditionHolds({ comparator: 'ABOVE', threshold: 8 }, 8.1)).toBe(true);
    expect(conditionHolds({ comparator: 'BELOW', threshold: 2 }, 2)).toBe(false);
    expect(conditionHolds({ comparator: 'BELOW', threshold: 2 }, 1.9)).toBe(true);
    expect(conditionHolds({ comparator: 'EQUALS', threshold: 0 }, 0)).toBe(true);
    expect(conditionHolds({ comparator: 'EQUALS', threshold: 0 }, 1)).toBe(false);
  });
});

describe('validateRule', () => {
  it('accepte une règle correcte et ses limites', () => {
    expect(validateRule({ label: 'Porte ouverte', threshold: 1, forSeconds: 0 })).toEqual([]);
    expect(validateRule({ label: 'x'.repeat(80), threshold: -5, forSeconds: 86_400 })).toEqual([]);
  });

  it('liste chaque problème', () => {
    expect(validateRule({ label: ' ', threshold: Number.NaN, forSeconds: 2.5 })).toEqual([
      'Le libellé doit contenir entre 1 et 80 caractères.',
      'Le seuil doit être un nombre.',
      'La durée doit être un nombre entier de secondes entre 0 et 86 400.',
    ]);
    expect(validateRule({ label: 'x'.repeat(81), threshold: 1, forSeconds: 86_401 })).toHaveLength(2);
    expect(validateRule({ label: 'ok', threshold: 1, forSeconds: -1 })).toHaveLength(1);
  });
});

describe('appliesTo', () => {
  it('cible le type de capteur, la zone si elle est précisée, et seulement les règles actives', () => {
    const cold = { kind: 'TEMPERATURE' as const, zoneId: 'FROID' };
    expect(appliesTo({ kind: 'TEMPERATURE', zoneId: 'FROID', enabled: true }, cold)).toBe(true);
    expect(appliesTo({ kind: 'TEMPERATURE', enabled: true }, cold)).toBe(true);
    expect(appliesTo({ kind: 'TEMPERATURE', zoneId: 'STOCKAGE', enabled: true }, cold)).toBe(false);
    expect(appliesTo({ kind: 'DOCK_DOOR', enabled: true }, cold)).toBe(false);
    expect(appliesTo({ kind: 'TEMPERATURE', enabled: false }, cold)).toBe(false);
  });
});
