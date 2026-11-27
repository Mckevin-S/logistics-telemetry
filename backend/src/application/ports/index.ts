import { Alert, AlertStatus } from '../../domain/alert';
import { AlertRule } from '../../domain/alert-rule';
import { AggregationWindow, Point } from '../../domain/aggregation';
import { Measurement } from '../../domain/measurement';
import { Sensor, Zone } from '../../domain/sensor';

/** Référentiel des zones et capteurs installés. */
export interface SensorCatalog {
  zones(): Promise<Zone[]>;
  sensors(): Promise<Sensor[]>;
}

/** Mesure enrichie de son capteur, pour l'écriture en base de séries temporelles. */
export interface StoredMeasurement extends Measurement {
  kind: Sensor['kind'];
  zoneId: string;
}

/** Base de séries temporelles. */
export interface MeasurementStore {
  write(measurements: readonly StoredMeasurement[]): Promise<void>;
  /** Historique agrégé d'un capteur entre deux instants (millisecondes). */
  history(sensor: Sensor, from: number, to: number, window: AggregationWindow): Promise<Point[]>;
  /** Dernière mesure connue de chaque capteur. */
  latest(): Promise<Map<string, Point>>;
  /** Somme des valeurs de chaque compteur entre deux instants. */
  totals(from: number, to: number): Promise<Map<string, number>>;
}

export interface RuleRepository {
  all(): Promise<AlertRule[]>;
  save(rule: AlertRule): Promise<void>;
}

export interface AlertFilter {
  status?: AlertStatus | 'OPEN';
  limit: number;
}

export interface AlertRepository {
  /** Alertes non résolues. */
  open(): Promise<Alert[]>;
  insert(alert: Alert): Promise<void>;
  /** Résout l'alerte non résolue d'un couple (règle, capteur), s'il y en a une. */
  resolve(ruleId: string, sensorId: string, at: number): Promise<Alert | undefined>;
  find(id: string): Promise<Alert | undefined>;
  acknowledge(id: string, at: number): Promise<Alert>;
  list(filter: AlertFilter): Promise<Alert[]>;
}

/** Événements diffusés en temps réel aux tableaux de bord. */
export type LiveEvent =
  | { type: 'measurements'; measurements: Measurement[] }
  | { type: 'alert'; alert: Alert };

export interface LivePublisher {
  publish(event: LiveEvent): void;
}

export interface Clock {
  now(): number;
}

export type IdGenerator = () => string;
