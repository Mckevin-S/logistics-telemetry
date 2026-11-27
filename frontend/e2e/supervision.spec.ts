import { expect, test, type APIRequestContext } from '@playwright/test';

/**
 * Parcours sur la pile complète : API, InfluxDB, PostgreSQL et simulateur qui envoie un lot toutes les 5 s.
 * Le scénario abaisse la règle de la chambre froide pour provoquer une alerte, l'acquitte, puis rétablit la règle.
 */
const COLD_RULE = { label: 'Chambre froide trop chaude', threshold: 8, forSeconds: 300, severity: 'CRITICAL', enabled: true };

async function restoreColdRule(request: APIRequestContext) {
  await request.put('/api/rules/COLD-TOO-WARM', { data: COLD_RULE });
}

test.afterAll(async ({ request }) => restoreColdRule(request));

test('la supervision reçoit les mesures en direct', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('status')).toHaveText('En direct');
  const instrument = page.getByTestId('instrument-TEMP-F1');
  await expect(instrument).toContainText('°C');
  const before = await instrument.locator('.meta').textContent();
  await expect(instrument.locator('.meta')).not.toHaveText(before ?? '', { timeout: 15_000 });
});

test("l'historique d'un capteur affiche ses mesures et son seuil", async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Chambre froide 1' }).first().click();
  await expect(page.getByRole('heading', { name: 'Chambre froide 1', level: 1 })).toBeVisible();
  await page.getByRole('button', { name: '6 h', exact: true }).click();
  await page.getByRole('button', { name: '5 min', exact: true }).click();
  await expect(page.locator('.recharts-line-curve')).toBeVisible();
  await expect(page.getByText('Seuil')).toBeVisible();
});

test('une règle abaissée déclenche une alerte, acquittée puis résolue', async ({ page }) => {
  await page.goto('/regles');
  await page.getByRole('button', { name: 'Modifier la règle Chambre froide trop chaude' }).click();
  const form = page.getByRole('form', { name: 'Modifier la règle Chambre froide trop chaude' });
  await form.getByLabel('Seuil').fill('0');
  await form.getByLabel('Durée (min)').fill('0');
  await form.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByRole('row', { name: /Chambre froide trop chaude/ })).toContainText('au-dessus de 0');

  await page.getByRole('link', { name: 'Supervision' }).click();
  await expect(page.getByTestId('instrument-TEMP-F1')).toHaveClass(/alerting/, { timeout: 15_000 });
  const feed = page.getByRole('complementary', { name: 'Alertes ouvertes' });
  const card = feed.getByRole('listitem', { name: 'Chambre froide trop chaude, Chambre froide 1' });
  await card.getByRole('button', { name: 'Acquitter' }).click();
  await expect(card).toContainText('Acquittée');

  await restoreColdRule(page.request);
  await expect(page.getByTestId('instrument-TEMP-F1')).not.toHaveClass(/alerting/, { timeout: 15_000 });

  await page.getByRole('link', { name: 'Alertes' }).click();
  await page.getByRole('button', { name: 'Résolues' }).click();
  await expect(page.getByRole('listitem', { name: 'Chambre froide trop chaude, Chambre froide 1' }).first()).toContainText('Résolue');
});

test("l'API refuse une règle invalide avec un message clair", async ({ request }) => {
  const response = await request.put('/api/rules/COLD-TOO-WARM', { data: { ...COLD_RULE, forSeconds: -5 } });
  expect(response.status()).toBe(400);
  expect(response.headers()['content-type']).toContain('application/problem+json');
  expect((await response.json()).errors.length).toBeGreaterThan(0);
});
