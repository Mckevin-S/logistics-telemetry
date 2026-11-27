import { Body, Controller, DefaultValuePipe, Get, HttpCode, Inject, MessageEvent, Param, ParseIntPipe, Post, Put, Query, Sse } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Observable, interval, map, merge } from 'rxjs';
import { AlertingService, RuleChanges } from '../../application/alerting.service';
import { IngestionService } from '../../application/ingestion.service';
import { MonitoringService } from '../../application/monitoring.service';
import { LiveEvent } from '../../application/ports';
import { DomainError } from '../../domain/errors';
import { ALERTING, INGESTION, LIVE, MONITORING } from './tokens';

@ApiTags('Mesures')
@Controller('api/measurements')
export class MeasurementController {
  constructor(@Inject(INGESTION) private readonly ingestion: IngestionService) {}

  @Post()
  @HttpCode(202)
  @ApiOperation({ summary: 'Recevoir un lot de mesures (1 000 au plus) ; les mesures invalides sont refusées une par une' })
  ingest(@Body() body: unknown) {
    const measurements = Array.isArray(body) ? body : (body as { measurements?: unknown })?.measurements;
    if (!Array.isArray(measurements)) {
      throw new DomainError('INVALID', ['Le corps doit être une liste de mesures, ou un objet { "measurements": [...] }.']);
    }
    return this.ingestion.ingest(measurements);
  }
}

@ApiTags('Supervision')
@Controller('api')
export class MonitoringController {
  constructor(@Inject(MONITORING) private readonly monitoring: MonitoringService) {}

  @Get('zones')
  @ApiOperation({ summary: 'Zones et capteurs, avec la dernière valeur de chacun' })
  zones() {
    return this.monitoring.overview();
  }

  @Get('sensors/:id')
  @ApiOperation({ summary: 'Consulter un capteur' })
  sensor(@Param('id') id: string) {
    return this.monitoring.sensor(id);
  }

  @Get('sensors/:id/history')
  @ApiOperation({ summary: "Historique agrégé d'un capteur (range : 1h, 6h, 24h ; window : 1m, 5m, 15m, 1h)" })
  history(@Param('id') id: string, @Query('range') range = '1h', @Query('window') window = '1m') {
    return this.monitoring.history(id, range, window);
  }

  @Get('flows')
  @ApiOperation({ summary: 'Débits des convoyeurs, portes ouvertes et alertes ouvertes, sur la dernière heure' })
  flows() {
    return this.monitoring.flows(60);
  }
}

@ApiTags('Alertes')
@Controller('api')
export class AlertController {
  constructor(@Inject(ALERTING) private readonly alerting: AlertingService) {}

  @Get('alerts')
  @ApiOperation({ summary: 'Alertes, des plus récentes aux plus anciennes (status : ACTIVE, ACKNOWLEDGED, RESOLVED, OPEN)' })
  list(@Query('status') status?: string, @Query('limit', new DefaultValuePipe(100), ParseIntPipe) limit = 100) {
    return this.alerting.list(status, limit);
  }

  @Post('alerts/:id/acknowledge')
  @HttpCode(200)
  @ApiOperation({ summary: 'Acquitter une alerte : elle reste ouverte tant que la condition tient' })
  acknowledge(@Param('id') id: string) {
    return this.alerting.acknowledge(id);
  }

  @Get('rules')
  @ApiOperation({ summary: "Règles d'alerte" })
  rules() {
    return this.alerting.listRules();
  }

  @Put('rules/:id')
  @ApiOperation({ summary: "Régler une règle d'alerte (libellé, seuil, durée, gravité, activation)" })
  updateRule(@Param('id') id: string, @Body() body: RuleChanges) {
    return this.alerting.updateRule(id, {
      label: body?.label,
      threshold: body?.threshold,
      forSeconds: body?.forSeconds,
      severity: body?.severity,
      enabled: body?.enabled,
    });
  }
}

/** Source des événements temps réel, fournie par l'assemblage (la diffusion RxJS en production). */
export interface LiveEvents {
  readonly events: Observable<LiveEvent>;
}

@ApiTags('Temps réel')
@Controller('api')
export class StreamController {
  constructor(@Inject(LIVE) private readonly live: LiveEvents) {}

  @Sse('stream')
  @ApiOperation({ summary: 'Flux temps réel (Server-Sent Events) : lots de mesures et changements d’alertes' })
  stream(): Observable<MessageEvent> {
    // Un battement toutes les 20 s garde la connexion ouverte derrière les proxys.
    const heartbeat = interval(20_000).pipe(map(() => ({ type: 'heartbeat', data: {} })));
    const events = this.live.events.pipe(
      map((e) => (e.type === 'measurements' ? { type: e.type, data: e.measurements } : { type: e.type, data: e.alert })),
    );
    return merge(events, heartbeat);
  }

  @Get('health')
  health() {
    return { status: 'UP' };
  }
}
