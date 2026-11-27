import { useEffect, useState } from 'react';
import { ApiError, api } from '../api/client';
import type { Alert } from '../api/types';
import { AlertList } from '../components/AlertList';
import { ErrorAlert } from '../components/ErrorAlert';
import { useReportLiveStatus } from '../lib/liveStatus';
import { upsertAlert } from '../lib/alerts';
import { useLive } from '../lib/useLive';
import { useNow } from '../lib/useNow';

type Filter = 'OPEN' | 'RESOLVED' | 'ALL';
const FILTERS: { value: Filter; label: string }[] = [
  { value: 'OPEN', label: 'Ouvertes' },
  { value: 'RESOLVED', label: 'Résolues' },
  { value: 'ALL', label: 'Toutes' },
];

export function AlertsPage() {
  const [filter, setFilter] = useState<Filter>('OPEN');
  const [alerts, setAlerts] = useState<Alert[]>();
  const [errors, setErrors] = useState<string[]>();
  const [pending, setPending] = useState<string>();
  const now = useNow();
  const report = useReportLiveStatus();

  useEffect(() => {
    let current = true;
    setAlerts(undefined);
    api
      .alerts(filter === 'ALL' ? undefined : filter, 200)
      .then((a) => current && setAlerts(a))
      .catch((e) => current && setErrors(e instanceof ApiError ? e.errors : ['Erreur inattendue.']));
    return () => {
      current = false;
    };
  }, [filter]);

  const status = useLive({
    onAlert: (alert) =>
      setAlerts((list) => {
        if (!list) return list;
        const matches = filter === 'ALL' || (filter === 'OPEN') === (alert.resolvedAt === undefined);
        return matches ? upsertAlert(list, alert) : list.filter((a) => a.id !== alert.id);
      }),
  });
  useEffect(() => {
    report(status);
    return () => report(undefined);
  }, [status, report]);

  async function acknowledge(alert: Alert) {
    setPending(alert.id);
    try {
      const updated = await api.acknowledge(alert.id);
      setAlerts((list) => list && upsertAlert(list, updated));
    } catch (e) {
      setErrors(e instanceof ApiError ? e.errors : ['Erreur inattendue.']);
    } finally {
      setPending(undefined);
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Alertes</h1>
          <p>Une alerte acquittée reste ouverte tant que sa condition tient ; elle se résout d'elle-même ensuite.</p>
        </div>
        <span className="segmented" role="group" aria-label="Filtrer les alertes">
          {FILTERS.map((f) => (
            <button key={f.value} type="button" aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}>
              {f.label}
            </button>
          ))}
        </span>
      </div>
      <ErrorAlert errors={errors} />
      {!alerts && !errors && <p className="empty">Chargement des alertes…</p>}
      {alerts && <AlertList alerts={alerts} now={now} onAcknowledge={acknowledge} pending={pending} />}
    </>
  );
}
