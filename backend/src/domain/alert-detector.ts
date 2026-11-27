import { AlertRule, appliesTo, conditionHolds } from './alert-rule';
import { Measurement } from './measurement';
import { Sensor } from './sensor';

export type AlertEvent =
  | { type: 'RAISED'; ruleId: string; sensorId: string; since: number; at: number; value: number }
  | { type: 'RESOLVED'; ruleId: string; sensorId: string; at: number; value: number };

interface Track {
  /** Instant de la dernière mesure prise en compte. */
  lastTimestamp: number;
  /** Depuis quand la condition tient sans interruption, s'il y a lieu. */
  conditionSince?: number;
  active: boolean;
}

/**
 * Détecteur d'alertes à fenêtre : pour chaque couple (règle, capteur), suit depuis quand la condition tient.
 *
 * - Une alerte se déclenche quand la condition tient depuis au moins `forSeconds`, une seule fois.
 * - Elle se résout à la première mesure où la condition ne tient plus.
 * - Les mesures arrivées en retard (plus anciennes que la dernière vue pour ce capteur) sont ignorées :
 *   elles ne peuvent pas réécrire le passé.
 */
export class AlertDetector {
  private readonly tracks = new Map<string, Track>();

  constructor(
    private rules: readonly AlertRule[],
    private readonly sensors: ReadonlyMap<string, Sensor>,
  ) {}

  /** Remplace les règles. Les suivis des règles supprimées ou désactivées sont oubliés. */
  updateRules(rules: readonly AlertRule[]): void {
    this.rules = rules;
    const live = new Set(rules.filter((r) => r.enabled).map((r) => r.id));
    for (const key of [...this.tracks.keys()]) {
      if (!live.has(key.split('|')[0])) this.tracks.delete(key);
    }
  }

  /** Marque une alerte comme active, par exemple au redémarrage à partir des alertes ouvertes en base. */
  restoreActive(ruleId: string, sensorId: string, since: number): void {
    this.tracks.set(`${ruleId}|${sensorId}`, { lastTimestamp: since, conditionSince: since, active: true });
  }

  /** Traite des mesures (dans n'importe quel ordre) et renvoie les alertes déclenchées ou résolues. */
  process(measurements: readonly Measurement[]): AlertEvent[] {
    const events: AlertEvent[] = [];
    const ordered = [...measurements].sort((a, b) => a.timestamp - b.timestamp);
    for (const m of ordered) {
      const sensor = this.sensors.get(m.sensorId);
      if (!sensor) continue;
      for (const rule of this.rules) {
        if (!appliesTo(rule, sensor)) continue;
        const event = this.step(rule, m);
        if (event) events.push(event);
      }
    }
    return events;
  }

  private step(rule: AlertRule, m: Measurement): AlertEvent | undefined {
    const key = `${rule.id}|${m.sensorId}`;
    const track = this.tracks.get(key) ?? { lastTimestamp: Number.NEGATIVE_INFINITY, active: false };
    if (m.timestamp < track.lastTimestamp) return undefined;
    track.lastTimestamp = m.timestamp;
    this.tracks.set(key, track);

    if (!conditionHolds(rule, m.value)) {
      track.conditionSince = undefined;
      if (track.active) {
        track.active = false;
        return { type: 'RESOLVED', ruleId: rule.id, sensorId: m.sensorId, at: m.timestamp, value: m.value };
      }
      return undefined;
    }

    track.conditionSince ??= m.timestamp;
    if (!track.active && m.timestamp - track.conditionSince >= rule.forSeconds * 1000) {
      track.active = true;
      return {
        type: 'RAISED',
        ruleId: rule.id,
        sensorId: m.sensorId,
        since: track.conditionSince,
        at: m.timestamp,
        value: m.value,
      };
    }
    return undefined;
  }
}
