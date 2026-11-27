import { DynamicModule, Module } from '@nestjs/common';
import { AlertingService } from './application/alerting.service';
import { IngestionService } from './application/ingestion.service';
import { MonitoringService } from './application/monitoring.service';
import { AlertRepository, Clock, IdGenerator, MeasurementStore, RuleRepository, SensorCatalog } from './application/ports';
import { AlertController, MeasurementController, MonitoringController, StreamController } from './adapters/http/controllers';
import { ALERTING, INGESTION, LIVE, MONITORING } from './adapters/http/tokens';
import { LiveHub } from './adapters/realtime/live-hub';

export interface Adapters {
  catalog: SensorCatalog;
  store: MeasurementStore;
  rules: RuleRepository;
  alerts: AlertRepository;
  clock: Clock;
  ids: IdGenerator;
}

/**
 * Assemble l'hexagone : les cas d'usage, écrits sans Nest, reçoivent ici leurs adaptateurs.
 * Les tests d'API passent des adaptateurs en mémoire, la production PostgreSQL et InfluxDB.
 */
@Module({})
export class AppModule {
  static with(adapters: Adapters): DynamicModule {
    const live = new LiveHub();
    const ingestion = new IngestionService(adapters.catalog, adapters.store, adapters.rules, adapters.alerts, live, adapters.clock, adapters.ids);
    const monitoring = new MonitoringService(adapters.catalog, adapters.store, adapters.alerts, adapters.clock);
    const alerting = new AlertingService(adapters.alerts, adapters.rules, live, adapters.clock, () => ingestion.reloadRules());
    return {
      module: AppModule,
      controllers: [MeasurementController, MonitoringController, AlertController, StreamController],
      providers: [
        { provide: LIVE, useValue: live },
        { provide: INGESTION, useValue: ingestion },
        { provide: MONITORING, useValue: monitoring },
        { provide: ALERTING, useValue: alerting },
      ],
    };
  }
}
