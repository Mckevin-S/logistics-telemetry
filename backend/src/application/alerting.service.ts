import { Alert, AlertStatus } from '../domain/alert';
import { AlertRule, validateRule } from '../domain/alert-rule';
import { DomainError } from '../domain/errors';
import { AlertRepository, Clock, LivePublisher, RuleRepository } from './ports';

const STATUSES = ['ACTIVE', 'ACKNOWLEDGED', 'RESOLVED', 'OPEN'] as const;

export type RuleChanges = Pick<AlertRule, 'label' | 'threshold' | 'forSeconds' | 'severity' | 'enabled'>;

/** Consultation et acquittement des alertes, réglage des règles. */
export class AlertingService {
  constructor(
    private readonly alerts: AlertRepository,
    private readonly rules: RuleRepository,
    private readonly live: LivePublisher,
    private readonly clock: Clock,
    private readonly onRulesChanged: () => Promise<void>,
  ) {}

  list(status?: string, limit = 100): Promise<Alert[]> {
    if (status !== undefined && !(STATUSES as readonly string[]).includes(status)) {
      throw new DomainError('INVALID', ['Le statut doit valoir ACTIVE, ACKNOWLEDGED, RESOLVED ou OPEN.']);
    }
    return this.alerts.list({ status: status as AlertStatus | 'OPEN' | undefined, limit: Math.min(Math.max(limit, 1), 500) });
  }

  async acknowledge(id: string): Promise<Alert> {
    const alert = await this.alerts.find(id);
    if (!alert) throw new DomainError('NOT_FOUND', [`Alerte introuvable : ${id}.`]);
    if (alert.resolvedAt !== undefined) throw new DomainError('CONFLICT', ['Cette alerte est déjà résolue.']);
    if (alert.acknowledgedAt !== undefined) return alert;
    const acknowledged = await this.alerts.acknowledge(id, this.clock.now());
    this.live.publish({ type: 'alert', alert: acknowledged });
    return acknowledged;
  }

  listRules(): Promise<AlertRule[]> {
    return this.rules.all();
  }

  async updateRule(id: string, changes: RuleChanges): Promise<AlertRule> {
    const existing = (await this.rules.all()).find((r) => r.id === id);
    if (!existing) throw new DomainError('NOT_FOUND', [`Règle introuvable : ${id}.`]);
    const errors = validateRule(changes);
    if (changes.severity !== 'WARNING' && changes.severity !== 'CRITICAL') {
      errors.push('La gravité doit valoir WARNING ou CRITICAL.');
    }
    if (typeof changes.enabled !== 'boolean') errors.push("L'activation doit valoir true ou false.");
    if (errors.length > 0) throw new DomainError('INVALID', errors);
    const updated: AlertRule = { ...existing, ...changes, label: changes.label.trim() };
    await this.rules.save(updated);
    await this.onRulesChanged();
    return updated;
  }
}
