import { AlertRule } from './domain/alert-rule';
import { Sensor, Zone } from './domain/sensor';

/**
 * Entrepôt de démonstration : cinq zones, douze capteurs, trois règles d'alerte.
 * Les migrations PostgreSQL insèrent les mêmes données.
 */
export const ZONES: Zone[] = [
  { id: 'RECEPTION', name: 'Réception' },
  { id: 'STOCKAGE', name: 'Stockage' },
  { id: 'FROID', name: 'Chambre froide' },
  { id: 'PREPARATION', name: 'Préparation' },
  { id: 'EXPEDITION', name: 'Expédition' },
];

export const SENSORS: Sensor[] = [
  { id: 'DOOR-Q1', name: 'Porte du quai 1', kind: 'DOCK_DOOR', zoneId: 'RECEPTION' },
  { id: 'DOOR-Q2', name: 'Porte du quai 2', kind: 'DOCK_DOOR', zoneId: 'RECEPTION' },
  { id: 'DOOR-Q3', name: 'Porte du quai 3', kind: 'DOCK_DOOR', zoneId: 'RECEPTION' },
  { id: 'CONV-R1', name: 'Convoyeur réception → stock', kind: 'CONVEYOR_COUNTER', zoneId: 'RECEPTION' },
  { id: 'TEMP-S1', name: 'Température du stockage', kind: 'TEMPERATURE', zoneId: 'STOCKAGE' },
  { id: 'TEMP-F1', name: 'Chambre froide 1', kind: 'TEMPERATURE', zoneId: 'FROID' },
  { id: 'TEMP-F2', name: 'Chambre froide 2', kind: 'TEMPERATURE', zoneId: 'FROID' },
  { id: 'CONV-P1', name: 'Convoyeur préparation 1', kind: 'CONVEYOR_COUNTER', zoneId: 'PREPARATION' },
  { id: 'CONV-P2', name: 'Convoyeur préparation 2', kind: 'CONVEYOR_COUNTER', zoneId: 'PREPARATION' },
  { id: 'CONV-E1', name: 'Convoyeur expédition', kind: 'CONVEYOR_COUNTER', zoneId: 'EXPEDITION' },
  { id: 'DOOR-E1', name: "Porte d'expédition 1", kind: 'DOCK_DOOR', zoneId: 'EXPEDITION' },
  { id: 'DOOR-E2', name: "Porte d'expédition 2", kind: 'DOCK_DOOR', zoneId: 'EXPEDITION' },
];

export const DEFAULT_RULES: AlertRule[] = [
  {
    id: 'COLD-TOO-WARM',
    label: 'Chambre froide trop chaude',
    kind: 'TEMPERATURE',
    zoneId: 'FROID',
    comparator: 'ABOVE',
    threshold: 8,
    forSeconds: 300,
    severity: 'CRITICAL',
    enabled: true,
  },
  {
    id: 'CONVEYOR-STOPPED',
    label: "Convoyeur à l'arrêt",
    kind: 'CONVEYOR_COUNTER',
    comparator: 'EQUALS',
    threshold: 0,
    forSeconds: 120,
    severity: 'WARNING',
    enabled: true,
  },
  {
    id: 'DOOR-LEFT-OPEN',
    label: 'Porte de quai ouverte trop longtemps',
    kind: 'DOCK_DOOR',
    comparator: 'EQUALS',
    threshold: 1,
    forSeconds: 900,
    severity: 'WARNING',
    enabled: true,
  },
];
