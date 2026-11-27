import { Severity } from './alert-rule';

/** Une alerte enregistrée : déclenchée, éventuellement acquittée par un opérateur, puis résolue. */
export interface Alert {
  id: string;
  ruleId: string;
  ruleLabel: string;
  severity: Severity;
  sensorId: string;
  sensorName: string;
  zoneId: string;
  /** Depuis quand la condition tenait au déclenchement. */
  conditionSince: number;
  raisedAt: number;
  raisedValue: number;
  acknowledgedAt?: number;
  resolvedAt?: number;
}

export type AlertStatus = 'ACTIVE' | 'ACKNOWLEDGED' | 'RESOLVED';

export function statusOf(alert: Pick<Alert, 'acknowledgedAt' | 'resolvedAt'>): AlertStatus {
  if (alert.resolvedAt !== undefined) return 'RESOLVED';
  return alert.acknowledgedAt !== undefined ? 'ACKNOWLEDGED' : 'ACTIVE';
}
