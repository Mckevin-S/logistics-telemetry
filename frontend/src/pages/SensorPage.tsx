import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api/client';
import type { Range, Window } from '../api/types';
import { AlertList } from '../components/AlertList';
import { ErrorAlert } from '../components/ErrorAlert';
import { HistoryChart } from '../components/HistoryChart';
import { COMPARATOR_LABEL, KIND_LABEL } from '../lib/format';
import { useAsync } from '../lib/useAsync';
import { useNow } from '../lib/useNow';

const RANGES: { value: Range; label: string }[] = [
  { value: '1h', label: '1 h' },
  { value: '6h', label: '6 h' },
  { value: '24h', label: '24 h' },
];
const WINDOWS: { value: Window; label: string }[] = [
  { value: '1m', label: '1 min' },
  { value: '5m', label: '5 min' },
  { value: '15m', label: '15 min' },
  { value: '1h', label: '1 h' },
];
const AGGREGATE_LABEL = { CONVEYOR_COUNTER: 'palettes comptées par fenêtre', TEMPERATURE: 'moyenne par fenêtre', DOCK_DOOR: 'ouverte au moins une fois dans la fenêtre' };

export function SensorPage() {
  const { id = '' } = useParams();
  const [range, setRange] = useState<Range>('1h');
  const [window, setWindow] = useState<Window>('1m');
  const now = useNow();
  const sensor = useAsync(() => api.sensor(id), [id]);
  const history = useAsync(() => api.history(id, range, window), [id, range, window]);
  const rules = useAsync(() => api.rules(), []);
  const alerts = useAsync(() => api.alerts(undefined, 500), [id]);

  if (sensor.errors) return <ErrorAlert title="Capteur introuvable" errors={sensor.errors} />;
  if (!sensor.data) return <p className="empty">Chargement du capteur…</p>;
  const s = sensor.data;
  const applicable = (rules.data ?? []).filter((r) => r.enabled && r.kind === s.kind && (!r.zoneId || r.zoneId === s.zoneId));
  const threshold = applicable.find((r) => r.comparator !== 'EQUALS')?.threshold;

  return (
    <>
      <div className="page-head">
        <div>
          <p className="meta">
            <Link to="/">Supervision</Link> / {s.name}
          </p>
          <h1>{s.name}</h1>
          <p>
            {KIND_LABEL[s.kind]} · identifiant {s.id} · unité : {s.unit}
          </p>
        </div>
      </div>

      <section className="panel" aria-labelledby="history-title">
        <div className="page-head" style={{ marginBottom: '1rem' }}>
          <div>
            <h2 id="history-title">Historique</h2>
            <p className="meta">Agrégat : {AGGREGATE_LABEL[s.kind]}.</p>
          </div>
          <div className="controls">
            <div role="group" aria-label="Période">
              <span className="control-label">Période</span>
              <span className="segmented">
                {RANGES.map((r) => (
                  <button key={r.value} type="button" aria-pressed={range === r.value} onClick={() => setRange(r.value)}>
                    {r.label}
                  </button>
                ))}
              </span>
            </div>
            <div role="group" aria-label="Fenêtre d'agrégation">
              <span className="control-label">Fenêtre</span>
              <span className="segmented">
                {WINDOWS.map((w) => (
                  <button key={w.value} type="button" aria-pressed={window === w.value} onClick={() => setWindow(w.value)}>
                    {w.label}
                  </button>
                ))}
              </span>
            </div>
          </div>
        </div>
        <ErrorAlert errors={history.errors} />
        {history.data && <HistoryChart points={history.data} kind={s.kind} threshold={threshold} />}
      </section>

      <section className="panel" aria-labelledby="rules-title">
        <h2 id="rules-title">Règles qui surveillent ce capteur</h2>
        {applicable.length === 0 ? (
          <p className="empty">Aucune règle active pour ce capteur.</p>
        ) : (
          <ul>
            {applicable.map((r) => (
              <li key={r.id}>
                {r.label} : valeur {COMPARATOR_LABEL[r.comparator]} {r.threshold} pendant {Math.round(r.forSeconds / 60)} min
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="panel" aria-labelledby="sensor-alerts-title">
        <h2 id="sensor-alerts-title" style={{ marginBottom: '1rem' }}>
          Alertes de ce capteur
        </h2>
        {alerts.data && <AlertList alerts={alerts.data.filter((a) => a.sensorId === id)} now={now} />}
      </section>
    </>
  );
}
