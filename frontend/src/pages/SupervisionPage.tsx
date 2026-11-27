import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, api } from '../api/client';
import type { Alert, FlowSummary, ZoneOverview } from '../api/types';
import { AlertList } from '../components/AlertList';
import { ErrorAlert } from '../components/ErrorAlert';
import { FlowBar } from '../components/FlowBar';
import { useReportLiveStatus } from '../lib/liveStatus';
import { ZoneBoard } from '../components/ZoneBoard';
import { upsertAlert } from '../lib/alerts';
import { applyMeasurements } from '../lib/applyMeasurements';
import { useLive } from '../lib/useLive';
import { useNow } from '../lib/useNow';

export function SupervisionPage() {
  const [zones, setZones] = useState<ZoneOverview[]>();
  const [flows, setFlows] = useState<FlowSummary>();
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [errors, setErrors] = useState<string[]>();
  const [pending, setPending] = useState<string>();
  const now = useNow();
  const report = useReportLiveStatus();

  const refreshFlows = useCallback(() => {
    api.flows().then(setFlows).catch(() => undefined);
  }, []);

  useEffect(() => {
    Promise.all([api.zones(), api.flows(), api.alerts('OPEN')])
      .then(([z, f, a]) => {
        setZones(z);
        setFlows(f);
        setAlerts(a);
      })
      .catch((e) => setErrors(e instanceof ApiError ? e.errors : ['Erreur inattendue.']));
    const id = window.setInterval(refreshFlows, 30_000);
    return () => window.clearInterval(id);
  }, [refreshFlows]);

  const status = useLive({
    onMeasurements: (measurements) => setZones((z) => z && applyMeasurements(z, measurements)),
    onAlert: (alert) => {
      setAlerts((list) => (alert.resolvedAt !== undefined ? list.filter((a) => a.id !== alert.id) : upsertAlert(list, alert)));
      refreshFlows();
    },
  });

  useEffect(() => {
    report(status);
    return () => report(undefined);
  }, [status, report]);

  const alertingSensors = useMemo(() => new Set(alerts.map((a) => a.sensorId)), [alerts]);
  const rates = useMemo(() => new Map(flows?.conveyors.map((c) => [c.sensorId, c.palletsPerHour])), [flows]);

  async function acknowledge(alert: Alert) {
    setPending(alert.id);
    try {
      const updated = await api.acknowledge(alert.id);
      setAlerts((list) => upsertAlert(list, updated));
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
          <h1>Supervision</h1>
          <p>Les capteurs de l'entrepôt en direct : convoyeurs, portes de quai et températures.</p>
        </div>
      </div>
      <ErrorAlert title="Supervision indisponible" errors={errors} />
      {flows && <FlowBar flows={flows} />}
      {!zones && !errors && <p className="empty">Chargement des capteurs…</p>}
      {zones && (
        <div className="supervision">
          <ZoneBoard zones={zones} alertingSensors={alertingSensors} rates={rates} />
          <aside className="feed" aria-labelledby="feed-title">
            <h2 id="feed-title">Alertes ouvertes</h2>
            <AlertList alerts={alerts} now={now} onAcknowledge={acknowledge} pending={pending} />
          </aside>
        </div>
      )}
    </>
  );
}
