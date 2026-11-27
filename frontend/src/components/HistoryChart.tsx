import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Point, SensorKind } from '../api/types';
import { formatAxis, formatShortTime, formatValue } from '../lib/format';

interface Props {
  points: Point[];
  kind: SensorKind;
  threshold?: number;
}

export function HistoryChart({ points, kind, threshold }: Props) {
  if (points.length === 0) return <p className="empty">Aucune mesure sur cette période.</p>;
  return (
    <ResponsiveContainer width="100%" height={300}>
      <LineChart data={points} margin={{ top: 8, right: 16, bottom: 4, left: 4 }}>
        <CartesianGrid stroke="#e1e7eb" vertical={false} />
        <XAxis dataKey="timestamp" type="number" domain={['dataMin', 'dataMax']} tickFormatter={formatShortTime} fontSize={12} />
        <YAxis fontSize={12} width={48} tickFormatter={formatAxis} allowDecimals={kind === 'TEMPERATURE'} domain={kind === 'DOCK_DOOR' ? [0, 1] : ['auto', 'auto']} />
        <Tooltip labelFormatter={(t) => formatShortTime(Number(t))} formatter={(v) => [formatValue(kind, Number(v)), 'Valeur']} />
        {threshold !== undefined && <ReferenceLine y={threshold} ifOverflow="extendDomain" stroke="#b3121f" strokeDasharray="4 4" label={{ value: 'Seuil', fontSize: 12, fill: '#b3121f', position: 'insideTopRight' }} />}
        <Line type={kind === 'TEMPERATURE' ? 'monotone' : 'stepAfter'} dataKey="value" stroke="#0b7a75" strokeWidth={2} dot={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}
