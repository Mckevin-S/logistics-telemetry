import { Pool } from 'pg';
import { Alert } from '../../domain/alert';
import { AlertRule } from '../../domain/alert-rule';
import { Sensor, Zone } from '../../domain/sensor';
import { AlertFilter, AlertRepository, RuleRepository, SensorCatalog } from '../../application/ports';

export class PostgresSensorCatalog implements SensorCatalog {
  constructor(private readonly pool: Pool) {}

  async zones(): Promise<Zone[]> {
    return (await this.pool.query<Zone>('select id, name from zone order by array_position(array[\'RECEPTION\',\'STOCKAGE\',\'FROID\',\'PREPARATION\',\'EXPEDITION\'], id), id')).rows;
  }

  async sensors(): Promise<Sensor[]> {
    return (await this.pool.query<Sensor>('select id, name, kind, zone_id as "zoneId" from sensor order by id')).rows;
  }
}

interface RuleRow {
  id: string;
  label: string;
  kind: AlertRule['kind'];
  zone_id: string | null;
  comparator: AlertRule['comparator'];
  threshold: number;
  for_seconds: number;
  severity: AlertRule['severity'];
  enabled: boolean;
}

export class PostgresRuleRepository implements RuleRepository {
  constructor(private readonly pool: Pool) {}

  async all(): Promise<AlertRule[]> {
    const rows = (await this.pool.query<RuleRow>('select * from alert_rule order by id')).rows;
    return rows.map((r) => ({
      id: r.id,
      label: r.label,
      kind: r.kind,
      ...(r.zone_id ? { zoneId: r.zone_id } : {}),
      comparator: r.comparator,
      threshold: r.threshold,
      forSeconds: r.for_seconds,
      severity: r.severity,
      enabled: r.enabled,
    }));
  }

  async save(rule: AlertRule): Promise<void> {
    await this.pool.query(
      `insert into alert_rule (id, label, kind, zone_id, comparator, threshold, for_seconds, severity, enabled)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       on conflict (id) do update set label = excluded.label, threshold = excluded.threshold,
         for_seconds = excluded.for_seconds, severity = excluded.severity, enabled = excluded.enabled`,
      [rule.id, rule.label, rule.kind, rule.zoneId ?? null, rule.comparator, rule.threshold, rule.forSeconds, rule.severity, rule.enabled],
    );
  }
}

interface AlertRow {
  id: string;
  rule_id: string;
  rule_label: string;
  severity: Alert['severity'];
  sensor_id: string;
  sensor_name: string;
  zone_id: string;
  condition_since: Date;
  raised_at: Date;
  raised_value: number;
  acknowledged_at: Date | null;
  resolved_at: Date | null;
}

const toAlert = (r: AlertRow): Alert => ({
  id: r.id,
  ruleId: r.rule_id,
  ruleLabel: r.rule_label,
  severity: r.severity,
  sensorId: r.sensor_id,
  sensorName: r.sensor_name,
  zoneId: r.zone_id,
  conditionSince: r.condition_since.getTime(),
  raisedAt: r.raised_at.getTime(),
  raisedValue: r.raised_value,
  ...(r.acknowledged_at ? { acknowledgedAt: r.acknowledged_at.getTime() } : {}),
  ...(r.resolved_at ? { resolvedAt: r.resolved_at.getTime() } : {}),
});

const iso = (ms: number) => new Date(ms).toISOString();

export class PostgresAlertRepository implements AlertRepository {
  constructor(private readonly pool: Pool) {}

  async open(): Promise<Alert[]> {
    return (await this.pool.query<AlertRow>('select * from alert where resolved_at is null order by raised_at desc')).rows.map(toAlert);
  }

  async insert(a: Alert): Promise<void> {
    await this.pool.query(
      `insert into alert (id, rule_id, rule_label, severity, sensor_id, sensor_name, zone_id, condition_since, raised_at, raised_value)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [a.id, a.ruleId, a.ruleLabel, a.severity, a.sensorId, a.sensorName, a.zoneId, iso(a.conditionSince), iso(a.raisedAt), a.raisedValue],
    );
  }

  async resolve(ruleId: string, sensorId: string, at: number): Promise<Alert | undefined> {
    const result = await this.pool.query<AlertRow>(
      'update alert set resolved_at = $3 where rule_id = $1 and sensor_id = $2 and resolved_at is null returning *',
      [ruleId, sensorId, iso(at)],
    );
    return result.rows[0] && toAlert(result.rows[0]);
  }

  async find(id: string): Promise<Alert | undefined> {
    const row = (await this.pool.query<AlertRow>('select * from alert where id = $1', [id])).rows[0];
    return row && toAlert(row);
  }

  async acknowledge(id: string, at: number): Promise<Alert> {
    const row = (
      await this.pool.query<AlertRow>(
        'update alert set acknowledged_at = coalesce(acknowledged_at, $2) where id = $1 returning *',
        [id, iso(at)],
      )
    ).rows[0];
    return toAlert(row);
  }

  async list(filter: AlertFilter): Promise<Alert[]> {
    const where = {
      ACTIVE: 'where resolved_at is null and acknowledged_at is null',
      ACKNOWLEDGED: 'where resolved_at is null and acknowledged_at is not null',
      RESOLVED: 'where resolved_at is not null',
      OPEN: 'where resolved_at is null',
    }[filter.status ?? 'OPEN'];
    const clause = filter.status ? where : '';
    return (await this.pool.query<AlertRow>(`select * from alert ${clause} order by raised_at desc limit $1`, [filter.limit])).rows.map(toAlert);
  }
}
