import type { SensorKind } from '../api/types';

const decimal = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const integer = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
const time = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: 'Europe/Paris' });
const shortTime = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' });
const dateTime = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Paris' });

/** Valeur d'un capteur, dans son unité : « 3,4 °C », « Ouverte », « 12 palettes ». */
export function formatValue(kind: SensorKind, value: number): string {
  switch (kind) {
    case 'TEMPERATURE':
      return `${decimal.format(value)} °C`;
    case 'DOCK_DOOR':
      return value === 1 ? 'Ouverte' : 'Fermée';
    case 'CONVEYOR_COUNTER':
      return `${integer.format(value)} palette${value > 1 ? 's' : ''}`;
  }
}

const axis = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });

export function formatAxis(value: number): string {
  return axis.format(value);
}

export function formatInteger(value: number): string {
  return integer.format(value);
}

export function formatTime(ms: number): string {
  return time.format(new Date(ms));
}

export function formatShortTime(ms: number): string {
  return shortTime.format(new Date(ms));
}

export function formatDateTime(ms: number): string {
  return dateTime.format(new Date(ms));
}

/** Durée écoulée lisible : « 45 s », « 12 min », « 2 h 05 ». */
export function formatDuration(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')}`;
}

export const KIND_LABEL: Record<SensorKind, string> = {
  CONVEYOR_COUNTER: 'Convoyeur',
  DOCK_DOOR: 'Porte de quai',
  TEMPERATURE: 'Température',
};

export const COMPARATOR_LABEL = { ABOVE: 'au-dessus de', BELOW: 'en dessous de', EQUALS: 'égale à' } as const;

/** Débit d'un convoyeur : « 293 palettes/h ». */
export function formatRate(palletsPerHour: number): string {
  return `${integer.format(palletsPerHour)} palettes/h`;
}
