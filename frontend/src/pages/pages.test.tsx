import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { FakeEventSource, T0, alert, flows, installEventSource, installFetch, rules, zones } from '../test/fakes';

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]} future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <App />
    </MemoryRouter>,
  );
}

beforeEach(() => installEventSource());
afterEach(() => vi.unstubAllGlobals());

describe('Supervision', () => {
  it('affiche les capteurs, le débit des convoyeurs et les alertes ouvertes', async () => {
    installFetch({
      'GET /api/zones': () => ({ body: zones }),
      'GET /api/flows': () => ({ body: flows }),
      'GET /api/alerts': () => ({ body: [alert()] }),
    });
    renderAt('/');
    const instrument = await screen.findByTestId('instrument-TEMP-F1');
    expect(instrument).toHaveTextContent(/3,2\s°C/);
    expect(instrument).toHaveClass('alerting');
    expect(screen.getByTestId('instrument-CONV-P1')).toHaveTextContent('120 palettes/h');
    expect(screen.getByRole('complementary', { name: 'Alertes ouvertes' })).toHaveTextContent('Chambre froide trop chaude');
  });

  it('met à jour les valeurs et les alertes reçues en direct', async () => {
    installFetch({
      'GET /api/zones': () => ({ body: zones }),
      'GET /api/flows': () => ({ body: flows }),
      'GET /api/alerts': () => ({ body: [] }),
    });
    renderAt('/');
    await screen.findByTestId('instrument-TEMP-F1');
    const source = FakeEventSource.latest();
    expect(source.url).toBe('/api/stream');

    act(() => source.open());
    expect(screen.getByRole('status')).toHaveTextContent('En direct');

    act(() => source.emit('measurements', [{ sensorId: 'TEMP-F1', timestamp: T0 + 5000, value: 9.4 }]));
    expect(screen.getByTestId('instrument-TEMP-F1')).toHaveTextContent(/9,4\s°C/);

    act(() => source.emit('alert', alert()));
    expect(screen.getByTestId('instrument-TEMP-F1')).toHaveClass('alerting');

    act(() => source.emit('alert', alert({ resolvedAt: T0 + 60_000 })));
    expect(screen.getByTestId('instrument-TEMP-F1')).not.toHaveClass('alerting');
    expect(screen.getByRole('complementary', { name: 'Alertes ouvertes' })).toHaveTextContent('Aucune alerte.');
  });

  it("acquitte une alerte depuis le fil", async () => {
    const calls = installFetch({
      'GET /api/zones': () => ({ body: zones }),
      'GET /api/flows': () => ({ body: flows }),
      'GET /api/alerts': () => ({ body: [alert()] }),
      'POST /api/alerts/a1/acknowledge': () => ({ body: alert({ acknowledgedAt: T0 + 1000 }) }),
    });
    renderAt('/');
    await userEvent.click(await screen.findByRole('button', { name: 'Acquitter' }));
    const feed = screen.getByRole('complementary', { name: 'Alertes ouvertes' });
    await waitFor(() => expect(within(feed).getByText('Acquittée')).toBeInTheDocument());
    expect(within(feed).queryByRole('button', { name: 'Acquitter' })).not.toBeInTheDocument();
    expect(calls.some((c) => c.path === '/api/alerts/a1/acknowledge' && c.init?.method === 'POST')).toBe(true);
  });

  it("explique quand l'API ne répond pas", async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    renderAt('/');
    expect(await screen.findByRole('alert')).toHaveTextContent("L'API ne répond pas");
  });
});

describe('Règles', () => {
  it('modifie une règle et affiche les erreurs de validation', async () => {
    let current = rules;
    let attempts = 0;
    const calls = installFetch({
      'GET /api/rules': () => ({ body: current }),
      'PUT /api/rules/COLD-TOO-WARM': (init) => {
        attempts += 1;
        if (attempts === 1) return { status: 400, body: { errors: ['Le seuil doit être un nombre.'] } };
        const changes = JSON.parse(String(init?.body));
        current = current.map((r) => (r.id === 'COLD-TOO-WARM' ? { ...r, ...changes } : r));
        return { body: current[0] };
      },
    });
    renderAt('/regles');
    await userEvent.click(await screen.findByRole('button', { name: 'Modifier la règle Chambre froide trop chaude' }));
    const form = screen.getByRole('form', { name: 'Modifier la règle Chambre froide trop chaude' });
    const threshold = within(form).getByLabelText('Seuil');

    await userEvent.click(within(form).getByRole('button', { name: 'Enregistrer' }));
    expect(await within(form).findByRole('alert')).toHaveTextContent('Le seuil doit être un nombre.');

    await userEvent.clear(threshold);
    await userEvent.type(threshold, '6');
    await userEvent.click(within(form).getByRole('button', { name: 'Enregistrer' }));

    const row = await screen.findByRole('row', { name: /Chambre froide trop chaude/ });
    expect(row).toHaveTextContent('au-dessus de 6');
    const body = JSON.parse(String(calls.filter((c) => c.init?.method === 'PUT').at(-1)?.init?.body));
    expect(body).toEqual({ label: 'Chambre froide trop chaude', threshold: 6, forSeconds: 300, severity: 'CRITICAL', enabled: true });
  });
});

describe('Navigation', () => {
  it('affiche une page claire pour une adresse inconnue', () => {
    renderAt('/nulle-part');
    expect(screen.getByRole('heading', { name: 'Page introuvable' })).toBeInTheDocument();
  });
});
