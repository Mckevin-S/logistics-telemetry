import { Alert } from '../domain/alert';
import { AggregationWindow, Point, WINDOWS, palletsPerHour } from '../domain/aggregation';
import { DomainError } from '../domain/errors';
import { Sensor, UNIT, Zone } from '../domain/sensor';
import { AlertRepository, Clock, MeasurementStore, SensorCatalog } from './ports';

export const RANGES = { '1h': 3_600_000, '6h': 6 * 3_600_000, '24h': 24 * 3_600_000 } as const;
export type Range = keyof typeof RANGES;

/** Au-delà de ce délai sans mesure, un capteur est considéré comme muet. */
export const SILENT_AFTER_MS = 60_000;

export interface SensorStatus extends Sensor {
  unit: string;
  last?: Point;
  silent: boolean;
  openAlerts: number;
}

export interface ZoneOverview extends Zone {
  sensors: SensorStatus[];
}

export interface FlowSummary {
  windowMinutes: number;
  conveyors: { sensorId: string; name: string; zoneId: string; pallets: number; palletsPerHour: number }[];
  totalPalletsPerHour: number;
  doorsOpen: number;
  openAlerts: { critical: number; warning: number };
}

/** Lecture de l'état de l'entrepôt : vue d'ensemble, historiques et débits. */
export class MonitoringService {
  constructor(
    private readonly catalog: SensorCatalog,
    private readonly store: MeasurementStore,
    private readonly alerts: AlertRepository,
    private readonly clock: Clock,
  ) {}

  async overview(): Promise<ZoneOverview[]> {
    const [zones, sensors, latest, open] = await Promise.all([
      this.catalog.zones(),
      this.catalog.sensors(),
      this.store.latest(),
      this.alerts.open(),
    ]);
    const now = this.clock.now();
    return zones.map((zone) => ({
      ...zone,
      sensors: sensors
        .filter((s) => s.zoneId === zone.id)
        .map((s) => {
          const last = latest.get(s.id);
          return {
            ...s,
            unit: UNIT[s.kind],
            last,
            silent: !last || now - last.timestamp > SILENT_AFTER_MS,
            openAlerts: open.filter((a) => a.sensorId === s.id).length,
          };
        }),
    }));
  }

  async sensor(id: string): Promise<Sensor & { unit: string }> {
    const sensor = (await this.catalog.sensors()).find((s) => s.id === id);
    if (!sensor) throw new DomainError('NOT_FOUND', [`Capteur introuvable : ${id}.`]);
    return { ...sensor, unit: UNIT[sensor.kind] };
  }

  async history(id: string, range: string, window: string): Promise<Point[]> {
    if (!(range in RANGES)) throw new DomainError('INVALID', ['La période doit valoir 1h, 6h ou 24h.']);
    if (!(WINDOWS as readonly string[]).includes(window)) {
      throw new DomainError('INVALID', ["La fenêtre d'agrégation doit valoir 1m, 5m, 15m ou 1h."]);
    }
    const sensor = await this.sensor(id);
    const to = this.clock.now();
    return this.store.history(sensor, to - RANGES[range as Range], to, window as AggregationWindow);
  }

  async flows(windowMinutes = 60): Promise<FlowSummary> {
    const to = this.clock.now();
    const durationMs = windowMinutes * 60_000;
    const [sensors, totals, latest, open] = await Promise.all([
      this.catalog.sensors(),
      this.store.totals(to - durationMs, to),
      this.store.latest(),
      this.alerts.open(),
    ]);
    const conveyors = sensors
      .filter((s) => s.kind === 'CONVEYOR_COUNTER')
      .map((s) => {
        const pallets = totals.get(s.id) ?? 0;
        return { sensorId: s.id, name: s.name, zoneId: s.zoneId, pallets, palletsPerHour: palletsPerHour(pallets, durationMs) };
      });
    return {
      windowMinutes,
      conveyors,
      totalPalletsPerHour: conveyors.reduce((acc, c) => acc + c.palletsPerHour, 0),
      doorsOpen: sensors.filter((s) => s.kind === 'DOCK_DOOR' && latest.get(s.id)?.value === 1).length,
      openAlerts: countBySeverity(open),
    };
  }
}

function countBySeverity(alerts: Alert[]) {
  return {
    critical: alerts.filter((a) => a.severity === 'CRITICAL').length,
    warning: alerts.filter((a) => a.severity === 'WARNING').length,
  };
}
