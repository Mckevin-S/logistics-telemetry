import { vi } from 'vitest';
import type { Alert, AlertRule, FlowSummary, ZoneOverview } from '../api/types';

/** EventSource de test : on pousse les événements à la main. */
export class FakeEventSource {
  static instances: FakeEventSource[] = [];
  static readonly CLOSED = 2;
  readyState = 0;
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  private listeners = new Map<string, ((e: MessageEvent) => void)[]>();
  constructor(readonly url: string) {
    FakeEventSource.instances.push(this);
  }
  addEventListener(type: string, fn: (e: MessageEvent) => void) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
  }
  close() {
    this.readyState = FakeEventSource.CLOSED;
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  emit(type: string, data: unknown) {
    for (const fn of this.listeners.get(type) ?? []) fn(new MessageEvent(type, { data: JSON.stringify(data) }));
  }
  static latest() {
    return FakeEventSource.instances[FakeEventSource.instances.length - 1];
  }
}

export function installEventSource() {
  FakeEventSource.instances = [];
  vi.stubGlobal('EventSource', FakeEventSource);
}

type Route = (init?: RequestInit) => { status?: number; body: unknown };

/** fetch de test : chaque chemin (sans la query) renvoie une réponse JSON. */
export function installFetch(routes: Record<string, Route>) {
  const calls: { path: string; init?: RequestInit }[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string, init?: RequestInit) => {
      calls.push({ path: input, init });
      const key = `${init?.method ?? 'GET'} ${input.split('?')[0]}`;
      const route = routes[key];
      if (!route) return new Response(JSON.stringify({ errors: [`Pas de route ${key}`] }), { status: 404 });
      const { status = 200, body } = route(init);
      return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
    }),
  );
  return calls;
}

export const T0 = Date.UTC(2027, 2, 1, 9, 0, 0);

export const zones: ZoneOverview[] = [
  {
    id: 'FROID',
    name: 'Chambre froide',
    sensors: [{ id: 'TEMP-F1', name: 'Chambre froide 1', kind: 'TEMPERATURE', zoneId: 'FROID', unit: '°C', last: { timestamp: T0, value: 3.2 }, silent: false, openAlerts: 0 }],
  },
  {
    id: 'PREPARATION',
    name: 'Préparation',
    sensors: [{ id: 'CONV-P1', name: 'Convoyeur préparation 1', kind: 'CONVEYOR_COUNTER', zoneId: 'PREPARATION', unit: 'palettes', last: { timestamp: T0, value: 4 }, silent: false, openAlerts: 0 }],
  },
];

export const flows: FlowSummary = {
  windowMinutes: 15,
  conveyors: [{ sensorId: 'CONV-P1', name: 'Convoyeur préparation 1', zoneId: 'PREPARATION', pallets: 30, palletsPerHour: 120 }],
  totalPalletsPerHour: 120,
  doorsOpen: 1,
  openAlerts: { critical: 0, warning: 0 },
};

export function alert(overrides: Partial<Alert> = {}): Alert {
  return {
    id: 'a1',
    ruleId: 'COLD-TOO-WARM',
    ruleLabel: 'Chambre froide trop chaude',
    severity: 'CRITICAL',
    sensorId: 'TEMP-F1',
    sensorName: 'Chambre froide 1',
    zoneId: 'FROID',
    conditionSince: T0 - 300_000,
    raisedAt: T0,
    raisedValue: 9.1,
    ...overrides,
  };
}

export const rules: AlertRule[] = [
  { id: 'COLD-TOO-WARM', label: 'Chambre froide trop chaude', kind: 'TEMPERATURE', zoneId: 'FROID', comparator: 'ABOVE', threshold: 8, forSeconds: 300, severity: 'CRITICAL', enabled: true },
  { id: 'CONVEYOR-STOPPED', label: 'Convoyeur à l\'arrêt', kind: 'CONVEYOR_COUNTER', comparator: 'EQUALS', threshold: 0, forSeconds: 120, severity: 'WARNING', enabled: true },
];
