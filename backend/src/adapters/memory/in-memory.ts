import { Alert, statusOf } from '../../domain/alert';
import { AlertRule } from '../../domain/alert-rule';
import { AggregationWindow, Point, aggregate } from '../../domain/aggregation';
import { Sensor, Zone } from '../../domain/sensor';
import {
  AlertFilter,
  AlertRepository,
  LiveEvent,
  LivePublisher,
  MeasurementStore,
  RuleRepository,
  SensorCatalog,
  StoredMeasurement,
} from '../../application/ports';

/** Adaptateurs en mémoire : tests des cas d'usage et de l'API sans base de données. */
export class InMemorySensorCatalog implements SensorCatalog {
  constructor(
    private readonly zoneList: Zone[],
    private readonly sensorList: Sensor[],
  ) {}
  async zones() {
    return this.zoneList;
  }
  async sensors() {
    return this.sensorList;
  }
}

export class InMemoryMeasurementStore implements MeasurementStore {
  readonly points: StoredMeasurement[] = [];

  async write(measurements: readonly StoredMeasurement[]) {
    this.points.push(...measurements);
  }

  async history(sensor: Sensor, from: number, to: number, window: AggregationWindow): Promise<Point[]> {
    const raw = this.points.filter((p) => p.sensorId === sensor.id && p.timestamp >= from && p.timestamp < to);
    return aggregate(raw, sensor.kind, window);
  }

  async latest() {
    const latest = new Map<string, Point>();
    for (const p of this.points) {
      const current = latest.get(p.sensorId);
      if (!current || p.timestamp >= current.timestamp) latest.set(p.sensorId, { timestamp: p.timestamp, value: p.value });
    }
    return latest;
  }

  async totals(from: number, to: number) {
    const totals = new Map<string, number>();
    for (const p of this.points) {
      if (p.kind !== 'CONVEYOR_COUNTER' || p.timestamp < from || p.timestamp >= to) continue;
      totals.set(p.sensorId, (totals.get(p.sensorId) ?? 0) + p.value);
    }
    return totals;
  }
}

export class InMemoryRuleRepository implements RuleRepository {
  constructor(private readonly rules: AlertRule[]) {}
  async all() {
    return this.rules.map((r) => ({ ...r }));
  }
  async save(rule: AlertRule) {
    const i = this.rules.findIndex((r) => r.id === rule.id);
    if (i >= 0) this.rules[i] = rule;
    else this.rules.push(rule);
  }
}

export class InMemoryAlertRepository implements AlertRepository {
  readonly alerts: Alert[] = [];

  async open() {
    return this.alerts.filter((a) => a.resolvedAt === undefined);
  }
  async insert(alert: Alert) {
    this.alerts.push({ ...alert });
  }
  async resolve(ruleId: string, sensorId: string, at: number) {
    const alert = this.alerts.find((a) => a.ruleId === ruleId && a.sensorId === sensorId && a.resolvedAt === undefined);
    if (!alert) return undefined;
    alert.resolvedAt = at;
    return { ...alert };
  }
  async find(id: string) {
    const alert = this.alerts.find((a) => a.id === id);
    return alert && { ...alert };
  }
  async acknowledge(id: string, at: number) {
    const alert = this.alerts.find((a) => a.id === id)!;
    alert.acknowledgedAt = at;
    return { ...alert };
  }
  async list(filter: AlertFilter) {
    return this.alerts
      .filter((a) => {
        if (!filter.status) return true;
        if (filter.status === 'OPEN') return a.resolvedAt === undefined;
        return statusOf(a) === filter.status;
      })
      .sort((a, b) => b.raisedAt - a.raisedAt)
      .slice(0, filter.limit)
      .map((a) => ({ ...a }));
  }
}

export class RecordingPublisher implements LivePublisher {
  readonly events: LiveEvent[] = [];
  publish(event: LiveEvent) {
    this.events.push(event);
  }
}
