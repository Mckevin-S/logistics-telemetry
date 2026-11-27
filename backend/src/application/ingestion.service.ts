import { Alert } from '../domain/alert';
import { AlertDetector, AlertEvent } from '../domain/alert-detector';
import { AlertRule } from '../domain/alert-rule';
import { DomainError } from '../domain/errors';
import { RawMeasurement, Rejection, validateBatch } from '../domain/measurement';
import { Sensor } from '../domain/sensor';
import { AlertRepository, Clock, IdGenerator, LivePublisher, MeasurementStore, RuleRepository, SensorCatalog } from './ports';

export const MAX_BATCH_SIZE = 1_000;

export interface IngestionResult {
  accepted: number;
  rejected: Rejection[];
  alertsRaised: number;
  alertsResolved: number;
}

/**
 * Reçoit les mesures des capteurs : validation, écriture en série temporelle, détection des alertes,
 * diffusion en temps réel. Les lots sont traités l'un après l'autre pour que la détection voie les mesures
 * dans l'ordre de réception.
 */
export class IngestionService {
  private sensors = new Map<string, Sensor>();
  private rules: AlertRule[] = [];
  private detector?: AlertDetector;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly catalog: SensorCatalog,
    private readonly store: MeasurementStore,
    private readonly ruleRepository: RuleRepository,
    private readonly alerts: AlertRepository,
    private readonly live: LivePublisher,
    private readonly clock: Clock,
    private readonly ids: IdGenerator,
  ) {}

  /** Charge capteurs et règles, et reprend le suivi des alertes restées ouvertes. */
  async init(): Promise<void> {
    this.sensors = new Map((await this.catalog.sensors()).map((s) => [s.id, s]));
    this.rules = await this.ruleRepository.all();
    this.detector = new AlertDetector(this.rules, this.sensors);
    for (const alert of await this.alerts.open()) {
      this.detector.restoreActive(alert.ruleId, alert.sensorId, alert.conditionSince);
    }
  }

  /** Appelé quand une règle change : la détection repart avec les nouvelles règles. */
  async reloadRules(): Promise<void> {
    this.rules = await this.ruleRepository.all();
    this.detector?.updateRules(this.rules);
  }

  ingest(raws: readonly RawMeasurement[]): Promise<IngestionResult> {
    const run = this.queue.then(() => this.ingestNow(raws));
    this.queue = run.catch(() => undefined);
    return run;
  }

  private async ingestNow(raws: readonly RawMeasurement[]): Promise<IngestionResult> {
    if (!this.detector) await this.init();
    if (raws.length === 0) throw new DomainError('INVALID', ['Le lot ne contient aucune mesure.']);
    if (raws.length > MAX_BATCH_SIZE) {
      throw new DomainError('INVALID', [`Un lot contient au plus ${MAX_BATCH_SIZE} mesures.`]);
    }

    const { accepted, rejected } = validateBatch(raws, this.sensors, this.clock.now());
    if (accepted.length > 0) {
      await this.store.write(
        accepted.map((m) => {
          const sensor = this.sensors.get(m.sensorId)!;
          return { ...m, kind: sensor.kind, zoneId: sensor.zoneId };
        }),
      );
      this.live.publish({ type: 'measurements', measurements: accepted });
    }

    let alertsRaised = 0;
    let alertsResolved = 0;
    for (const event of this.detector!.process(accepted)) {
      const alert = await this.record(event);
      if (!alert) continue;
      if (event.type === 'RAISED') alertsRaised++;
      else alertsResolved++;
      this.live.publish({ type: 'alert', alert });
    }
    return { accepted: accepted.length, rejected, alertsRaised, alertsResolved };
  }

  private async record(event: AlertEvent): Promise<Alert | undefined> {
    if (event.type === 'RESOLVED') return this.alerts.resolve(event.ruleId, event.sensorId, event.at);
    const rule = this.rules.find((r) => r.id === event.ruleId)!;
    const sensor = this.sensors.get(event.sensorId)!;
    const alert: Alert = {
      id: this.ids(),
      ruleId: rule.id,
      ruleLabel: rule.label,
      severity: rule.severity,
      sensorId: sensor.id,
      sensorName: sensor.name,
      zoneId: sensor.zoneId,
      conditionSince: event.since,
      raisedAt: event.at,
      raisedValue: event.value,
    };
    await this.alerts.insert(alert);
    return alert;
  }
}
