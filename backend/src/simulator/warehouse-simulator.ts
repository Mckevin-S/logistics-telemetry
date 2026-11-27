import { RawMeasurement } from '../domain/measurement';
import { Sensor } from '../domain/sensor';

/** Générateur pseudo-aléatoire à graine (mulberry32) : la même graine rejoue la même journée. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Pas entre deux messages d'un capteur. */
export const TICK_MS = 5_000;

/** Incident programmé : un capteur sort de son fonctionnement normal pendant une durée donnée. */
export interface Incident {
  kind: 'CONVEYOR_JAM' | 'COLD_ROOM_DOOR' | 'DOOR_LEFT_OPEN';
  sensorId: string;
  start: number;
  durationMs: number;
}

const MINUTE = 60_000;

/**
 * Incidents de la démonstration, répétés toutes les deux heures à partir du départ :
 * un bourrage de convoyeur, une chambre froide qui se réchauffe, une porte de quai oubliée ouverte.
 * Chacun est conçu pour dépasser la durée de sa règle d'alerte, puis rentrer dans l'ordre.
 */
export function demoIncidents(start: number, hours: number): Incident[] {
  const incidents: Incident[] = [];
  const conveyors = ['CONV-P1', 'CONV-E1', 'CONV-P2', 'CONV-R1'];
  for (let cycle = 0; cycle * 2 < hours; cycle++) {
    const base = start + cycle * 120 * MINUTE;
    incidents.push({ kind: 'CONVEYOR_JAM', sensorId: conveyors[cycle % conveyors.length], start: base + 3 * MINUTE, durationMs: 4 * MINUTE });
    incidents.push({ kind: 'COLD_ROOM_DOOR', sensorId: cycle % 2 === 0 ? 'TEMP-F1' : 'TEMP-F2', start: base + 6 * MINUTE, durationMs: 16 * MINUTE });
    incidents.push({ kind: 'DOOR_LEFT_OPEN', sensorId: cycle % 2 === 0 ? 'DOOR-Q2' : 'DOOR-E1', start: base + 10 * MINUTE, durationMs: 18 * MINUTE });
    incidents.push({ kind: 'CONVEYOR_JAM', sensorId: conveyors[(cycle + 2) % conveyors.length], start: base + 65 * MINUTE, durationMs: 3 * MINUTE });
  }
  return incidents;
}

interface DoorState {
  openUntil: number;
  nextOpening: number;
}

/**
 * Capteurs simulés d'un entrepôt. À chaque pas, chaque capteur émet une mesure :
 * - les convoyeurs comptent les palettes vues pendant le pas (environ une palette toutes les 12 à 16 s) ;
 * - les portes de quai s'ouvrent 6 à 12 minutes pour un camion, puis restent fermées 10 à 40 minutes ;
 * - les températures oscillent autour de leur consigne (3 °C en chambre froide, 16 °C en stockage).
 */
export class WarehouseSimulator {
  private readonly random: () => number;
  private readonly doors = new Map<string, DoorState>();
  private readonly temperatures = new Map<string, number>();

  constructor(
    private readonly sensors: readonly Sensor[],
    private readonly incidents: readonly Incident[],
    seed: number,
    start: number,
  ) {
    this.random = seededRandom(seed);
    for (const s of sensors) {
      if (s.kind === 'DOCK_DOOR') this.doors.set(s.id, { openUntil: 0, nextOpening: start + this.between(0, 20) * MINUTE });
      if (s.kind === 'TEMPERATURE') this.temperatures.set(s.id, this.setpoint(s));
    }
  }

  /** Mesures de tous les capteurs à l'instant {@code t}. */
  step(t: number): RawMeasurement[] {
    return this.sensors.map((s) => ({ sensorId: s.id, timestamp: t, value: this.value(s, t) }));
  }

  /** Mesures de tous les capteurs, pas à pas, de {@code from} (inclus) à {@code to} (exclu). */
  range(from: number, to: number): RawMeasurement[] {
    const out: RawMeasurement[] = [];
    for (let t = from; t < to; t += TICK_MS) out.push(...this.step(t));
    return out;
  }

  private value(sensor: Sensor, t: number): number {
    const incident = this.incidents.find((i) => i.sensorId === sensor.id && t >= i.start && t < i.start + i.durationMs);
    switch (sensor.kind) {
      case 'CONVEYOR_COUNTER':
        if (incident?.kind === 'CONVEYOR_JAM') return 0;
        return this.random() < 0.35 ? (this.random() < 0.15 ? 2 : 1) : 0;
      case 'DOCK_DOOR':
        return incident?.kind === 'DOOR_LEFT_OPEN' ? 1 : this.door(sensor.id, t);
      case 'TEMPERATURE':
        return this.temperature(sensor, t, incident);
    }
  }

  private door(id: string, t: number): number {
    const state = this.doors.get(id)!;
    if (t < state.openUntil) return 1;
    if (t >= state.nextOpening) {
      state.openUntil = t + this.between(6, 12) * MINUTE;
      state.nextOpening = state.openUntil + this.between(10, 40) * MINUTE;
      return 1;
    }
    return 0;
  }

  private temperature(sensor: Sensor, t: number, incident?: Incident): number {
    const setpoint = this.setpoint(sensor);
    let current = this.temperatures.get(sensor.id)!;
    if (incident?.kind === 'COLD_ROOM_DOOR') {
      // Porte de la chambre froide restée ouverte : réchauffement vers 11 °C, puis la porte se referme.
      const elapsed = (t - incident.start) / incident.durationMs;
      const target = elapsed < 0.75 ? 11.5 : setpoint;
      current += (target - current) * 0.04;
    } else {
      current += (setpoint - current) * 0.05 + (this.random() - 0.5) * 0.12;
    }
    this.temperatures.set(sensor.id, current);
    return Math.round(current * 10) / 10;
  }

  private setpoint(sensor: Sensor): number {
    return sensor.zoneId === 'FROID' ? 3 : 16;
  }

  private between(min: number, max: number): number {
    return min + this.random() * (max - min);
  }
}
