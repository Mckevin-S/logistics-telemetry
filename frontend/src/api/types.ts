export type SensorKind = 'CONVEYOR_COUNTER' | 'DOCK_DOOR' | 'TEMPERATURE';
export type Severity = 'WARNING' | 'CRITICAL';

export interface Point {
  timestamp: number;
  value: number;
}

export interface Sensor {
  id: string;
  name: string;
  kind: SensorKind;
  zoneId: string;
  unit: string;
}

export interface SensorStatus extends Sensor {
  last?: Point;
  silent: boolean;
  openAlerts: number;
}

export interface ZoneOverview {
  id: string;
  name: string;
  sensors: SensorStatus[];
}

export interface FlowSummary {
  windowMinutes: number;
  conveyors: { sensorId: string; name: string; zoneId: string; pallets: number; palletsPerHour: number }[];
  totalPalletsPerHour: number;
  doorsOpen: number;
  openAlerts: { critical: number; warning: number };
}

export interface Alert {
  id: string;
  ruleId: string;
  ruleLabel: string;
  severity: Severity;
  sensorId: string;
  sensorName: string;
  zoneId: string;
  conditionSince: number;
  raisedAt: number;
  raisedValue: number;
  acknowledgedAt?: number;
  resolvedAt?: number;
}

export interface AlertRule {
  id: string;
  label: string;
  kind: SensorKind;
  zoneId?: string;
  comparator: 'ABOVE' | 'BELOW' | 'EQUALS';
  threshold: number;
  forSeconds: number;
  severity: Severity;
  enabled: boolean;
}

export interface Measurement {
  sensorId: string;
  timestamp: number;
  value: number;
}

export type Range = '1h' | '6h' | '24h';
export type Window = '1m' | '5m' | '15m' | '1h';
