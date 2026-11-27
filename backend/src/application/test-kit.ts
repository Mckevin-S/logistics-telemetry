import {
  InMemoryAlertRepository,
  InMemoryMeasurementStore,
  InMemoryRuleRepository,
  InMemorySensorCatalog,
  RecordingPublisher,
} from '../adapters/memory/in-memory';
import { DEFAULT_RULES, SENSORS, ZONES } from '../catalog';
import { AlertingService } from './alerting.service';
import { IngestionService } from './ingestion.service';
import { MonitoringService } from './monitoring.service';

/** Monte les cas d'usage sur des adaptateurs en mémoire, avec une horloge réglable. */
export function testKit(start = Date.parse('2026-11-27T10:00:00Z')) {
  const clock = { t: start, now() { return this.t; } };
  let counter = 0;
  const ids = () => `alert-${++counter}`;
  const catalog = new InMemorySensorCatalog(ZONES, SENSORS);
  const store = new InMemoryMeasurementStore();
  const rules = new InMemoryRuleRepository(DEFAULT_RULES.map((r) => ({ ...r })));
  const alerts = new InMemoryAlertRepository();
  const live = new RecordingPublisher();
  const ingestion = new IngestionService(catalog, store, rules, alerts, live, clock, ids);
  const monitoring = new MonitoringService(catalog, store, alerts, clock);
  const alerting = new AlertingService(alerts, rules, live, clock, () => ingestion.reloadRules());
  return { clock, store, rules, alerts, live, ingestion, monitoring, alerting };
}
