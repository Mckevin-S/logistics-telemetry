import { Link } from 'react-router-dom';
import type { Alert } from '../api/types';
import { alertStatus } from '../lib/alerts';
import { formatDateTime, formatDuration } from '../lib/format';

interface Props {
  alerts: Alert[];
  now: number;
  onAcknowledge?: (alert: Alert) => void;
  pending?: string;
}

export function AlertList({ alerts, now, onAcknowledge, pending }: Props) {
  if (alerts.length === 0) return <p className="empty">Aucune alerte.</p>;
  return (
    <ul className="alerts">
      {alerts.map((a) => {
        const status = alertStatus(a);
        const open = a.resolvedAt === undefined;
        return (
          <li key={a.id} className={`alert-card ${a.severity}${open ? '' : ' resolved'}`} aria-label={`${a.ruleLabel}, ${a.sensorName}`}>
            <div>
              <span className={`badge ${open ? a.severity : 'neutral'}`}>{a.severity === 'CRITICAL' ? 'Critique' : 'Avertissement'}</span>{' '}
              <span className="badge neutral">{status}</span>
            </div>
            <strong>{a.ruleLabel}</strong>
            <span>
              <Link to={`/capteurs/${a.sensorId}`}>{a.sensorName}</Link>
            </span>
            <span className="meta">
              Déclenchée le {formatDateTime(a.raisedAt)}
              {open ? `, depuis ${formatDuration(now - a.conditionSince)}` : `, résolue après ${formatDuration(a.resolvedAt! - a.conditionSince)}`}
            </span>
            {onAcknowledge && status === 'Active' && (
              <div>
                <button type="button" className="button" disabled={pending === a.id} onClick={() => onAcknowledge(a)}>
                  {pending === a.id ? 'Acquittement…' : 'Acquitter'}
                </button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
