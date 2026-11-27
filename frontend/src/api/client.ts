import type { Alert, AlertRule, FlowSummary, Point, Range, Sensor, Window, ZoneOverview } from './types';

/** Erreur renvoyée par l'API, avec la liste des problèmes en français. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly errors: string[],
  ) {
    super(errors.join(' '));
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { ...init, headers: init?.body ? { 'Content-Type': 'application/json' } : undefined });
  } catch {
    throw new ApiError(0, ["L'API ne répond pas. Vérifiez qu'elle est démarrée."]);
  }
  if (!response.ok) {
    let errors = [`Erreur ${response.status}.`];
    try {
      const body = await response.json();
      if (Array.isArray(body.errors) && body.errors.length > 0) errors = body.errors;
    } catch {
      /* corps vide ou non JSON */
    }
    throw new ApiError(response.status, errors);
  }
  return (await response.json()) as T;
}

export type RuleChanges = Pick<AlertRule, 'label' | 'threshold' | 'forSeconds' | 'severity' | 'enabled'>;

export const api = {
  zones: () => request<ZoneOverview[]>('/api/zones'),
  flows: () => request<FlowSummary>('/api/flows'),
  sensor: (id: string) => request<Sensor>(`/api/sensors/${encodeURIComponent(id)}`),
  history: (id: string, range: Range, window: Window) =>
    request<Point[]>(`/api/sensors/${encodeURIComponent(id)}/history?range=${range}&window=${window}`),
  alerts: (status?: 'OPEN' | 'RESOLVED' | 'ACTIVE' | 'ACKNOWLEDGED', limit = 100) =>
    request<Alert[]>(`/api/alerts?limit=${limit}${status ? `&status=${status}` : ''}`),
  acknowledge: (id: string) => request<Alert>(`/api/alerts/${encodeURIComponent(id)}/acknowledge`, { method: 'POST' }),
  rules: () => request<AlertRule[]>('/api/rules'),
  updateRule: (id: string, changes: RuleChanges) =>
    request<AlertRule>(`/api/rules/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(changes) }),
};
