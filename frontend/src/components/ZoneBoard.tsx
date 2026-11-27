import { Link } from 'react-router-dom';
import type { SensorStatus, ZoneOverview } from '../api/types';
import { formatRate, formatTime, formatValue } from '../lib/format';

/** Plan des zones : chaque capteur est un instrument qui affiche sa dernière valeur. */
interface Props {
  zones: ZoneOverview[];
  alertingSensors: Set<string>;
  /** Débit horaire des convoyeurs, affiché à la place du dernier comptage de 5 s. */
  rates?: Map<string, number>;
}

export function ZoneBoard({ zones, alertingSensors, rates }: Props) {
  return (
    <div className="zones">
      {zones.map((zone) => (
        <section key={zone.id} className="zone" aria-labelledby={`zone-${zone.id}`}>
          <h2 id={`zone-${zone.id}`}>{zone.name}</h2>
          <ul className="instruments">
            {zone.sensors.map((s) => (
              <Instrument key={s.id} sensor={s} alerting={alertingSensors.has(s.id)} rate={rates?.get(s.id)} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Instrument({ sensor, alerting, rate }: { sensor: SensorStatus; alerting: boolean; rate?: number }) {
  const classes = ['instrument', alerting ? 'alerting' : '', sensor.silent ? 'silent' : ''].filter(Boolean).join(' ');
  return (
    <li className={classes} data-testid={`instrument-${sensor.id}`}>
      <Link to={`/capteurs/${sensor.id}`}>{sensor.name}</Link>
      <span className="reading" key={sensor.last?.timestamp}>
        <span className="flash">{reading(sensor, rate)}</span>
      </span>
      <span className="meta">
        {sensor.last ? (sensor.silent ? `Muet depuis ${formatTime(sensor.last.timestamp)}` : `À ${formatTime(sensor.last.timestamp)}`) : 'Aucune mesure'}
        {alerting && ' · en alerte'}
      </span>
    </li>
  );
}

function reading(sensor: SensorStatus, rate?: number): string {
  if (!sensor.last) return '—';
  if (sensor.kind === 'CONVEYOR_COUNTER' && rate !== undefined) return formatRate(rate);
  return formatValue(sensor.kind, sensor.last.value);
}
