import type { FlowSummary } from '../api/types';
import { formatInteger } from '../lib/format';

export function FlowBar({ flows }: { flows: FlowSummary }) {
  return (
    <dl className="flowbar" aria-label="Flux de la dernière heure">
      <div>
        <dt>Palettes par heure, tous convoyeurs</dt>
        <dd>{formatInteger(flows.totalPalletsPerHour)}</dd>
      </div>
      <div>
        <dt>Portes de quai ouvertes</dt>
        <dd>{flows.doorsOpen}</dd>
      </div>
      <div>
        <dt>Alertes critiques ouvertes</dt>
        <dd className={flows.openAlerts.critical > 0 ? 'critical' : undefined}>{flows.openAlerts.critical}</dd>
      </div>
      <div>
        <dt>Avertissements ouverts</dt>
        <dd className={flows.openAlerts.warning > 0 ? 'warning' : undefined}>{flows.openAlerts.warning}</dd>
      </div>
    </dl>
  );
}
