import { AlertRule } from './alert-rule';
import { Sensor } from './sensor';

export const SENSORS: Sensor[] = [
  { id: 'CONV-R1', name: 'Convoyeur réception 1', kind: 'CONVEYOR_COUNTER', zoneId: 'RECEPTION' },
  { id: 'DOOR-Q1', name: 'Porte du quai 1', kind: 'DOCK_DOOR', zoneId: 'RECEPTION' },
  { id: 'TEMP-F1', name: 'Chambre froide 1', kind: 'TEMPERATURE', zoneId: 'FROID' },
  { id: 'TEMP-S1', name: 'Stockage ambiant', kind: 'TEMPERATURE', zoneId: 'STOCKAGE' },
];

export const sensorMap = new Map(SENSORS.map((s) => [s.id, s]));

export const rule = (overrides: Partial<AlertRule> = {}): AlertRule => ({
  id: 'TEMP-HIGH',
  label: 'Chambre froide trop chaude',
  kind: 'TEMPERATURE',
  zoneId: 'FROID',
  comparator: 'ABOVE',
  threshold: 8,
  forSeconds: 300,
  severity: 'CRITICAL',
  enabled: true,
  ...overrides,
});
