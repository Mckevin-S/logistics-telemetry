import type { Alert } from '../api/types';

/** Insère ou remplace une alerte reçue en temps réel, sans doublon, la plus récente en tête. */
export function upsertAlert(alerts: Alert[], alert: Alert): Alert[] {
  const others = alerts.filter((a) => a.id !== alert.id);
  return [alert, ...others].sort((a, b) => b.raisedAt - a.raisedAt);
}

export function alertStatus(alert: Alert): 'Active' | 'Acquittée' | 'Résolue' {
  if (alert.resolvedAt !== undefined) return 'Résolue';
  return alert.acknowledgedAt !== undefined ? 'Acquittée' : 'Active';
}
