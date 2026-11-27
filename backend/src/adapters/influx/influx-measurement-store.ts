import {
  InfluxDB,
  Point as InfluxPoint,
  QueryApi,
  WriteApi,
  flux,
  fluxDateTime,
  fluxDuration,
  fluxExpression,
  fluxString,
} from '@influxdata/influxdb-client';
import { AGGREGATE, AggregationWindow, Point } from '../../domain/aggregation';
import { Sensor } from '../../domain/sensor';
import { MeasurementStore, StoredMeasurement } from '../../application/ports';

export interface InfluxSettings {
  url: string;
  token: string;
  org: string;
  bucket: string;
}

const MEASUREMENT = 'sensor_reading';

/**
 * Séries temporelles dans InfluxDB 2 : une série par capteur (étiquettes sensor_id, zone_id, kind), champ « value ».
 * Les agrégats sont calculés par InfluxDB (aggregateWindow), avec la même convention que le domaine
 * (la fonction d'agrégat vient de AGGREGATE : sum, mean ou max, jamais d'une saisie) :
 * fenêtres alignées sur l'époque Unix, datées par leur fin.
 */
export class InfluxMeasurementStore implements MeasurementStore {
  private readonly writeApi: WriteApi;
  private readonly queryApi: QueryApi;

  constructor(private readonly settings: InfluxSettings) {
    const client = new InfluxDB({ url: settings.url, token: settings.token });
    this.writeApi = client.getWriteApi(settings.org, settings.bucket, 'ms', { flushInterval: 0 });
    this.queryApi = client.getQueryApi(settings.org);
  }

  async write(measurements: readonly StoredMeasurement[]): Promise<void> {
    this.writeApi.writePoints(
      measurements.map((m) =>
        new InfluxPoint(MEASUREMENT)
          .tag('sensor_id', m.sensorId)
          .tag('zone_id', m.zoneId)
          .tag('kind', m.kind)
          .floatField('value', m.value)
          .timestamp(m.timestamp),
      ),
    );
    await this.writeApi.flush();
  }

  async history(sensor: Sensor, from: number, to: number, window: AggregationWindow): Promise<Point[]> {
    const query = flux`from(bucket: ${this.settings.bucket})
      |> range(start: ${fluxDateTime(new Date(from).toISOString())}, stop: ${fluxDateTime(new Date(to).toISOString())})
      |> filter(fn: (r) => r._measurement == ${MEASUREMENT} and r._field == "value" and r.sensor_id == ${fluxString(sensor.id)})
      |> aggregateWindow(every: ${fluxDuration(window)}, fn: ${fluxExpression(AGGREGATE[sensor.kind])}, createEmpty: false)`;
    const rows = await this.queryApi.collectRows<{ _time: string; _value: number }>(query);
    return rows.map((r) => ({ timestamp: Date.parse(r._time), value: round(r._value) }));
  }

  async latest(): Promise<Map<string, Point>> {
    const query = flux`from(bucket: ${this.settings.bucket})
      |> range(start: -24h)
      |> filter(fn: (r) => r._measurement == ${MEASUREMENT} and r._field == "value")
      |> group(columns: ["sensor_id"])
      |> last()`;
    const rows = await this.queryApi.collectRows<{ sensor_id: string; _time: string; _value: number }>(query);
    return new Map(rows.map((r) => [r.sensor_id, { timestamp: Date.parse(r._time), value: r._value }]));
  }

  async totals(from: number, to: number): Promise<Map<string, number>> {
    const query = flux`from(bucket: ${this.settings.bucket})
      |> range(start: ${fluxDateTime(new Date(from).toISOString())}, stop: ${fluxDateTime(new Date(to).toISOString())})
      |> filter(fn: (r) => r._measurement == ${MEASUREMENT} and r._field == "value" and r.kind == "CONVEYOR_COUNTER")
      |> group(columns: ["sensor_id"])
      |> sum()`;
    const rows = await this.queryApi.collectRows<{ sensor_id: string; _value: number }>(query);
    return new Map(rows.map((r) => [r.sensor_id, r._value]));
  }

  async close(): Promise<void> {
    await this.writeApi.close();
  }
}

function round(value: number) {
  return Math.round(value * 100) / 100;
}
