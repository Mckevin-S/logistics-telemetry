import fc from 'fast-check';
import { AlertDetector, AlertEvent } from './alert-detector';
import { rule, sensorMap } from './fixtures';
import { Measurement } from './measurement';

const T0 = Date.parse('2026-11-27T10:00:00Z');
const temp = (secondsAfter: number, value: number): Measurement => ({
  sensorId: 'TEMP-F1',
  timestamp: T0 + secondsAfter * 1000,
  value,
});

describe('AlertDetector', () => {
  it("déclenche l'alerte quand la condition tient depuis la durée minimale, et une seule fois", () => {
    const detector = new AlertDetector([rule()], sensorMap);

    expect(detector.process([temp(0, 9), temp(120, 9.5), temp(299, 10)])).toEqual([]);
    expect(detector.process([temp(300, 10)])).toEqual([
      { type: 'RAISED', ruleId: 'TEMP-HIGH', sensorId: 'TEMP-F1', since: T0, at: T0 + 300_000, value: 10 },
    ]);
    expect(detector.process([temp(400, 11), temp(500, 12)])).toEqual([]);
  });

  it("résout l'alerte à la première mesure revenue sous le seuil", () => {
    const detector = new AlertDetector([rule()], sensorMap);
    detector.process([temp(0, 9), temp(300, 9)]);

    expect(detector.process([temp(360, 7.5)])).toEqual([
      { type: 'RESOLVED', ruleId: 'TEMP-HIGH', sensorId: 'TEMP-F1', at: T0 + 360_000, value: 7.5 },
    ]);
  });

  it('repart de zéro quand la condition est interrompue avant la durée minimale', () => {
    const detector = new AlertDetector([rule()], sensorMap);

    const events = detector.process([temp(0, 9), temp(200, 7), temp(250, 9), temp(500, 9), temp(550, 9)]);

    expect(events).toEqual([
      { type: 'RAISED', ruleId: 'TEMP-HIGH', sensorId: 'TEMP-F1', since: T0 + 250_000, at: T0 + 550_000, value: 9 },
    ]);
  });

  it('traite les mesures dans leur ordre chronologique, même reçues dans le désordre', () => {
    const detector = new AlertDetector([rule()], sensorMap);
    const events = detector.process([temp(300, 9), temp(0, 9)]);
    expect(events.map((e) => e.type)).toEqual(['RAISED']);
  });

  it('ignore une mesure arrivée en retard, plus ancienne que la dernière vue', () => {
    const detector = new AlertDetector([rule()], sensorMap);
    detector.process([temp(0, 9), temp(300, 9)]);

    expect(detector.process([temp(100, 5)])).toEqual([]);
    expect(detector.process([temp(400, 5)]).map((e) => e.type)).toEqual(['RESOLVED']);
  });

  it("n'applique une règle qu'au type et à la zone visés, et ignore les règles désactivées", () => {
    const detector = new AlertDetector([rule(), rule({ id: 'OFF', enabled: false, forSeconds: 0 })], sensorMap);
    const door: Measurement = { sensorId: 'DOOR-Q1', timestamp: T0, value: 1 };
    const unknown: Measurement = { sensorId: 'NOPE', timestamp: T0, value: 1 };
    const ambient: Measurement = { sensorId: 'TEMP-S1', timestamp: T0 + 900_000, value: 18 };
    expect(detector.process([door, unknown, temp(0, 50), { ...ambient, timestamp: T0 }, ambient])).toEqual([]);
  });

  it('une durée nulle déclenche dès la première mesure', () => {
    const detector = new AlertDetector(
      [rule({ id: 'DOOR', kind: 'DOCK_DOOR', zoneId: undefined, comparator: 'EQUALS', threshold: 1, forSeconds: 0 })],
      sensorMap,
    );
    expect(detector.process([{ sensorId: 'DOOR-Q1', timestamp: T0, value: 1 }]).map((e) => e.type)).toEqual(['RAISED']);
  });

  it('oublie le suivi des règles retirées, et reprend une alerte restaurée au redémarrage', () => {
    const detector = new AlertDetector([rule()], sensorMap);
    detector.process([temp(0, 9)]);
    detector.updateRules([rule({ id: 'OTHER' })]);
    detector.updateRules([rule()]);
    expect(detector.process([temp(300, 9)])).toEqual([]);

    const restarted = new AlertDetector([rule()], sensorMap);
    restarted.restoreActive('TEMP-HIGH', 'TEMP-F1', T0);
    expect(restarted.process([temp(600, 9)])).toEqual([]);
    expect(restarted.process([temp(660, 4)]).map((e) => e.type)).toEqual(['RESOLVED']);
  });
});

describe('AlertDetector – propriétés', () => {
  const series = fc.array(
    fc.record({ dt: fc.integer({ min: 1, max: 240 }), value: fc.double({ min: -5, max: 20, noNaN: true }) }),
    { maxLength: 80 },
  );
  const forSeconds = fc.integer({ min: 0, max: 900 });

  function run(steps: { dt: number; value: number }[], duration: number) {
    const detector = new AlertDetector([rule({ forSeconds: duration })], sensorMap);
    let t = 0;
    const measurements = steps.map((s) => temp((t += s.dt), s.value));
    return { measurements, events: detector.process(measurements) };
  }

  it('déclenchements et résolutions alternent, en commençant par un déclenchement', () => {
    fc.assert(
      fc.property(series, forSeconds, (steps, duration) => {
        const { events } = run(steps, duration);
        events.forEach((e: AlertEvent, i) => expect(e.type).toBe(i % 2 === 0 ? 'RAISED' : 'RESOLVED'));
      }),
    );
  });

  it("une alerte n'est déclenchée qu'après une condition tenue sans interruption pendant toute la durée", () => {
    fc.assert(
      fc.property(series, forSeconds, (steps, duration) => {
        const { measurements, events } = run(steps, duration);
        for (const e of events.filter((x) => x.type === 'RAISED')) {
          if (e.type !== 'RAISED') continue;
          expect(e.at - e.since).toBeGreaterThanOrEqual(duration * 1000);
          const window = measurements.filter((m) => m.timestamp >= e.since && m.timestamp <= e.at);
          window.forEach((m) => expect(m.value).toBeGreaterThan(8));
        }
      }),
    );
  });

  it('une condition jamais remplie ne déclenche jamais rien', () => {
    fc.assert(
      fc.property(series, forSeconds, (steps, duration) => {
        const cold = steps.map((s) => ({ ...s, value: Math.min(s.value, 8) }));
        expect(run(cold, duration).events).toEqual([]);
      }),
    );
  });

  it('découper le flux en lots ne change pas les alertes', () => {
    fc.assert(
      fc.property(series, forSeconds, fc.integer({ min: 1, max: 10 }), (steps, duration, chunk) => {
        const { measurements, events } = run(steps, duration);
        const detector = new AlertDetector([rule({ forSeconds: duration })], sensorMap);
        const chunked: AlertEvent[] = [];
        for (let i = 0; i < measurements.length; i += chunk) {
          chunked.push(...detector.process(measurements.slice(i, i + chunk)));
        }
        expect(chunked).toEqual(events);
      }),
    );
  });
});
