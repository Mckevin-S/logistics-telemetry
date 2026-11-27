import { useState, type FormEvent } from 'react';
import { ApiError, api } from '../api/client';
import type { AlertRule } from '../api/types';
import { ErrorAlert } from '../components/ErrorAlert';
import { COMPARATOR_LABEL, KIND_LABEL } from '../lib/format';
import { useAsync } from '../lib/useAsync';

export function RulesPage() {
  const { data: rules, errors, reload } = useAsync(() => api.rules(), []);
  const [editing, setEditing] = useState<string>();

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Règles d'alerte</h1>
          <p>Une alerte se déclenche quand la condition tient sans interruption pendant la durée indiquée.</p>
        </div>
      </div>
      <ErrorAlert errors={errors} />
      {rules && (
        <div className="panel table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Règle</th>
                <th scope="col">Condition</th>
                <th scope="col" className="num">Durée</th>
                <th scope="col">Gravité</th>
                <th scope="col">État</th>
                <th scope="col" />
              </tr>
            </thead>
            <tbody>
              {rules.map((r) =>
                editing === r.id ? (
                  <RuleEditor key={r.id} rule={r} onDone={() => { setEditing(undefined); reload(); }} onCancel={() => setEditing(undefined)} />
                ) : (
                  <tr key={r.id}>
                    <th scope="row">{r.label}</th>
                    <td>
                      {KIND_LABEL[r.kind]}
                      {r.zoneId ? ` (${r.zoneId})` : ''} {COMPARATOR_LABEL[r.comparator]} {r.threshold}{r.kind === 'TEMPERATURE' ? ' °C' : ''}
                    </td>
                    <td className="num">{Math.round(r.forSeconds / 60)} min</td>
                    <td>
                      <span className={`badge ${r.severity}`}>{r.severity === 'CRITICAL' ? 'Critique' : 'Avertissement'}</span>
                    </td>
                    <td>{r.enabled ? 'Active' : 'Désactivée'}</td>
                    <td>
                      <button type="button" className="button" onClick={() => setEditing(r.id)} aria-label={`Modifier la règle ${r.label}`}>
                        Modifier
                      </button>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

function RuleEditor({ rule, onDone, onCancel }: { rule: AlertRule; onDone: () => void; onCancel: () => void }) {
  const [label, setLabel] = useState(rule.label);
  const [threshold, setThreshold] = useState(String(rule.threshold));
  const [minutes, setMinutes] = useState(String(rule.forSeconds / 60));
  const [severity, setSeverity] = useState(rule.severity);
  const [enabled, setEnabled] = useState(rule.enabled);
  const [errors, setErrors] = useState<string[]>();
  const [saving, setSaving] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setErrors(undefined);
    try {
      await api.updateRule(rule.id, {
        label,
        threshold: threshold === '' ? Number.NaN : Number(threshold),
        forSeconds: Math.round(Number(minutes) * 60),
        severity,
        enabled,
      });
      onDone();
    } catch (e) {
      setErrors(e instanceof ApiError ? e.errors : ['Erreur inattendue.']);
      setSaving(false);
    }
  }

  return (
    <tr>
      <td colSpan={6}>
        <form onSubmit={save} aria-label={`Modifier la règle ${rule.label}`} style={{ display: 'grid', gap: '0.75rem' }}>
          <ErrorAlert title="La règle n'est pas valide" errors={errors} />
          <div className="controls">
            <label>
              <span className="control-label">Libellé</span>
              <input type="text" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={80} style={{ width: '18rem' }} />
            </label>
            <label>
              <span className="control-label">Seuil</span>
              <input type="number" step="0.1" value={threshold} onChange={(e) => setThreshold(e.target.value)} />
            </label>
            <label>
              <span className="control-label">Durée (min)</span>
              <input type="number" step="0.5" min={0} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
            </label>
            <label>
              <span className="control-label">Gravité</span>
              <select value={severity} onChange={(e) => setSeverity(e.target.value as AlertRule['severity'])}>
                <option value="WARNING">Avertissement</option>
                <option value="CRITICAL">Critique</option>
              </select>
            </label>
            <label>
              <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /> Active
            </label>
          </div>
          <div className="controls">
            <button className="button primary" type="submit" disabled={saving}>
              {saving ? 'Enregistrement…' : 'Enregistrer'}
            </button>
            <button className="button" type="button" onClick={onCancel}>
              Annuler
            </button>
          </div>
        </form>
      </td>
    </tr>
  );
}
