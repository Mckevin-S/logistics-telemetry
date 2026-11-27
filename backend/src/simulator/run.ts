import { SENSORS } from '../catalog';
import { MAX_BATCH_SIZE } from '../application/ingestion.service';
import { RawMeasurement } from '../domain/measurement';
import { TICK_MS, WarehouseSimulator, demoIncidents } from './warehouse-simulator';

/**
 * Simulateur de capteurs : envoie les mesures de l'entrepôt de démonstration à l'API.
 * Au démarrage, il reconstitue les dernières heures (BACKFILL_HOURS) pour que les courbes et l'historique
 * des alertes ne soient pas vides, puis émet en temps réel, un lot toutes les 5 secondes.
 */
const API_URL = process.env.API_URL ?? 'http://localhost:8080';
const BACKFILL_HOURS = Number(process.env.BACKFILL_HOURS ?? '6');
const SEED = Number(process.env.SEED ?? '2027');

async function post(measurements: RawMeasurement[]) {
  for (let i = 0; i < measurements.length; i += MAX_BATCH_SIZE) {
    const response = await fetch(`${API_URL}/api/measurements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(measurements.slice(i, i + MAX_BATCH_SIZE)),
    });
    if (!response.ok) throw new Error(`L'API a répondu ${response.status} : ${await response.text()}`);
  }
}

async function waitForApi() {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      if ((await fetch(`${API_URL}/api/health`)).ok) return;
    } catch {
      /* l'API démarre encore */
    }
    await new Promise((r) => setTimeout(r, 2_000));
  }
  throw new Error(`L'API ${API_URL} ne répond pas.`);
}

async function main() {
  await waitForApi();
  const now = Math.floor(Date.now() / TICK_MS) * TICK_MS;
  const start = now - BACKFILL_HOURS * 3_600_000;
  const simulator = new WarehouseSimulator(SENSORS, demoIncidents(start, BACKFILL_HOURS + 48), SEED, start);

  console.log(`Reconstitution des ${BACKFILL_HOURS} dernières heures…`);
  await post(simulator.range(start, now));
  console.log('Émission en temps réel, un lot toutes les 5 secondes.');

  let t = now;
  setInterval(() => {
    const batch = simulator.step(t);
    t += TICK_MS;
    post(batch).catch((e) => console.error(e.message));
  }, TICK_MS);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
