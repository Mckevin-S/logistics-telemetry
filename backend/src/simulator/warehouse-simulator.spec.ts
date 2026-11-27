import { DEFAULT_RULES, SENSORS } from '../catalog';
import { AlertDetector } from '../domain/alert-detector';
import { validateBatch } from '../domain/measurement';
import { TICK_MS, WarehouseSimulator, demoIncidents, seededRandom } from './warehouse-simulator';

const START = Date.parse('2026-11-27T06:00:00Z');
const HOUR = 3_600_000;
const sensors = new Map(SENSORS.map((s) => [s.id, s]));

function simulate(hours: number, seed = 2027) {
  const simulator = new WarehouseSimulator(SENSORS, demoIncidents(START, hours), seed, START);
  return simulator.range(START, START + hours * HOUR);
}

describe('WarehouseSimulator', () => {
  it('émet une mesure par capteur toutes les 5 secondes, toutes valides', () => {
    const raws = simulate(1);
    expect(raws).toHaveLength(SENSORS.length * (HOUR / TICK_MS));
    const { rejected } = validateBatch(raws, sensors, START + HOUR);
    expect(rejected).toEqual([]);
  });

  it('rejoue exactement la même journée avec la même graine', () => {
    expect(simulate(1, 7)).toEqual(simulate(1, 7));
    expect(simulate(1, 7)).not.toEqual(simulate(1, 8));
  });

  it("chaque incident de démonstration déclenche son alerte, puis l'alerte se résout", () => {
    const raws = simulate(2);
    const { accepted } = validateBatch(raws, sensors, START + 2 * HOUR);
    const events = new AlertDetector(DEFAULT_RULES, sensors).process(accepted);
    const raised = events.filter((e) => e.type === 'RAISED').map((e) => `${e.ruleId}|${e.sensorId}`);

    expect(raised).toEqual(
      expect.arrayContaining(['CONVEYOR-STOPPED|CONV-P1', 'COLD-TOO-WARM|TEMP-F1', 'DOOR-LEFT-OPEN|DOOR-Q2', 'CONVEYOR-STOPPED|CONV-P2']),
    );
    for (const key of raised) {
      expect(events.filter((e) => e.type === 'RESOLVED' && `${e.ruleId}|${e.sensorId}` === key)).toHaveLength(1);
    }
  });

  it("en dehors des incidents, le fonctionnement normal ne déclenche pas d'alerte", () => {
    const simulator = new WarehouseSimulator(SENSORS, [], 2027, START);
    const raws = simulator.range(START, START + 4 * HOUR);
    const { accepted } = validateBatch(raws, sensors, START + 4 * HOUR);
    expect(new AlertDetector(DEFAULT_RULES, sensors).process(accepted)).toEqual([]);
  });

  it('les températures normales restent proches de leur consigne', () => {
    const temps = simulate(1).filter((m) => m.sensorId === 'TEMP-S1').map((m) => m.value as number);
    expect(Math.min(...temps)).toBeGreaterThan(14);
    expect(Math.max(...temps)).toBeLessThan(18);
  });
});

describe('seededRandom', () => {
  it('donne des nombres entre 0 et 1, reproductibles', () => {
    const a = seededRandom(1);
    const b = seededRandom(1);
    for (let i = 0; i < 1000; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});
