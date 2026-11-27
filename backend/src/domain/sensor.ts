/** Types de capteurs installés dans l'entrepôt. */
export type SensorKind = 'CONVEYOR_COUNTER' | 'DOCK_DOOR' | 'TEMPERATURE';

export const SENSOR_KINDS: readonly SensorKind[] = ['CONVEYOR_COUNTER', 'DOCK_DOOR', 'TEMPERATURE'];

export interface Zone {
  id: string;
  name: string;
}

export interface Sensor {
  id: string;
  name: string;
  kind: SensorKind;
  zoneId: string;
}

/** Unité affichée pour chaque type de capteur. */
export const UNIT: Record<SensorKind, string> = {
  CONVEYOR_COUNTER: 'palettes',
  DOCK_DOOR: 'ouverte (1) / fermée (0)',
  TEMPERATURE: '°C',
};
