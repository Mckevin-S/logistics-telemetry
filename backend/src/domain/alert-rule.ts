import { Sensor, SensorKind } from './sensor';

export type Comparator = 'ABOVE' | 'BELOW' | 'EQUALS';
export type Severity = 'WARNING' | 'CRITICAL';

/**
 * Règle d'alerte : une condition sur la valeur d'un type de capteur, qui doit tenir sans interruption
 * pendant une durée minimale avant de déclencher une alerte.
 */
export interface AlertRule {
  id: string;
  label: string;
  kind: SensorKind;
  /** Zone visée ; sans zone, la règle s'applique à tous les capteurs du type. */
  zoneId?: string;
  comparator: Comparator;
  threshold: number;
  forSeconds: number;
  severity: Severity;
  enabled: boolean;
}

export function appliesTo(rule: Pick<AlertRule, 'kind' | 'zoneId' | 'enabled'>, sensor: Pick<Sensor, 'kind' | 'zoneId'>): boolean {
  return rule.enabled && rule.kind === sensor.kind && (rule.zoneId === undefined || rule.zoneId === sensor.zoneId);
}

export function conditionHolds(rule: Pick<AlertRule, 'comparator' | 'threshold'>, value: number): boolean {
  switch (rule.comparator) {
    case 'ABOVE':
      return value > rule.threshold;
    case 'BELOW':
      return value < rule.threshold;
    case 'EQUALS':
      return value === rule.threshold;
  }
}

/** Vérifie une règle saisie ; renvoie la liste des problèmes, en français. */
export function validateRule(rule: Pick<AlertRule, 'label' | 'threshold' | 'forSeconds'>): string[] {
  const errors: string[] = [];
  if (!rule.label || rule.label.trim().length === 0 || rule.label.length > 80) {
    errors.push('Le libellé doit contenir entre 1 et 80 caractères.');
  }
  if (!Number.isFinite(rule.threshold)) errors.push('Le seuil doit être un nombre.');
  if (!Number.isInteger(rule.forSeconds) || rule.forSeconds < 0 || rule.forSeconds > 86_400) {
    errors.push('La durée doit être un nombre entier de secondes entre 0 et 86 400.');
  }
  return errors;
}
