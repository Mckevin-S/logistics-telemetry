import { AlertRepository, MeasurementStore, StoredMeasurement } from '../src/application/ports';
import { Alert } from '../src/domain/alert';
import { SENSORS } from '../src/catalog';

/**
 * Contrats des ports de stockage : les mêmes vérifications s'appliquent à l'adaptateur en mémoire
 * et aux vrais adaptateurs (PostgreSQL, InfluxDB), pour que les tests rapides restent représentatifs.
 */
/** Début de l'heure en cours : les mesures sont dans le passé et les fenêtres tombent sur des heures rondes. */
export const NOW = Math.floor(Date.now() / 3_600_000) * 3_600_000;
const at = (minutesAgo: number) => NOW - minutesAgo * 60_000;
const sensor = (id: string) => SENSORS.find((s) => s.id === id)!;
const m = (id: string, minutesAgo: number, value: number): StoredMeasurement => ({
  sensorId: id,
  timestamp: at(minutesAgo),
  value,
  kind: sensor(id).kind,
  zoneId: sensor(id).zoneId,
});

export function measurementStoreContract(name: string, create: () => Promise<MeasurementStore>) {
  describe(`MeasurementStore – ${name}`, () => {
    let store: MeasurementStore;
    beforeAll(async () => {
      store = await create();
      await store.write([
        m('CONV-P1', 50, 4), m('CONV-P1', 49, 6), m('CONV-P1', 20, 3), m('CONV-P1', 90, 100),
        m('TEMP-F1', 40, 3), m('TEMP-F1', 39, 4), m('TEMP-F1', 1, 5.5),
        m('DOOR-Q1', 30, 1), m('DOOR-Q1', 2, 0),
      ]);
    });

    it('agrège un compteur par somme, en fenêtres datées par leur fin', async () => {
      expect(await store.history(sensor('CONV-P1'), at(60), NOW, '15m')).toEqual([
        { timestamp: at(45), value: 10 },
        { timestamp: at(15), value: 3 },
      ]);
    });

    it('agrège une température par moyenne et une porte par maximum', async () => {
      expect(await store.history(sensor('TEMP-F1'), at(60), NOW, '1h')).toEqual([
        { timestamp: NOW, value: 4.17 },
      ]);
      expect(await store.history(sensor('DOOR-Q1'), at(60), NOW, '1h')).toEqual([
        { timestamp: NOW, value: 1 },
      ]);
    });

    it('donne la dernière mesure de chaque capteur', async () => {
      const latest = await store.latest();
      expect(latest.get('TEMP-F1')).toEqual({ timestamp: at(1), value: 5.5 });
      expect(latest.get('DOOR-Q1')).toEqual({ timestamp: at(2), value: 0 });
      expect(latest.get('CONV-E1')).toBeUndefined();
    });

    it('totalise les compteurs sur une période, sans les autres capteurs', async () => {
      const totals = await store.totals(at(60), NOW);
      expect(totals.get('CONV-P1')).toBe(13);
      expect(totals.has('TEMP-F1')).toBe(false);
    });
  });
}

const alert = (id: string, ruleId: string, sensorId: string, minutesAgo: number): Alert => ({
  id,
  ruleId,
  ruleLabel: 'Règle',
  severity: 'WARNING',
  sensorId,
  sensorName: sensor(sensorId).name,
  zoneId: sensor(sensorId).zoneId,
  conditionSince: at(minutesAgo + 2),
  raisedAt: at(minutesAgo),
  raisedValue: 0,
});

export function alertRepositoryContract(name: string, create: () => Promise<AlertRepository>) {
  describe(`AlertRepository – ${name}`, () => {
    let repo: AlertRepository;
    beforeAll(async () => {
      repo = await create();
      await repo.insert(alert('a1', 'CONVEYOR-STOPPED', 'CONV-P1', 30));
      await repo.insert(alert('a2', 'CONVEYOR-STOPPED', 'CONV-E1', 20));
      await repo.insert(alert('a3', 'DOOR-LEFT-OPEN', 'DOOR-Q1', 10));
    });

    it('résout, acquitte et filtre les alertes par statut, des plus récentes aux plus anciennes', async () => {
      expect((await repo.resolve('CONVEYOR-STOPPED', 'CONV-P1', at(5)))?.resolvedAt).toBe(at(5));
      expect(await repo.resolve('CONVEYOR-STOPPED', 'CONV-P1', at(4))).toBeUndefined();
      expect((await repo.acknowledge('a2', at(3))).acknowledgedAt).toBe(at(3));

      expect((await repo.open()).map((a) => a.id).sort()).toEqual(['a2', 'a3']);
      expect((await repo.list({ status: 'ACTIVE', limit: 10 })).map((a) => a.id)).toEqual(['a3']);
      expect((await repo.list({ status: 'ACKNOWLEDGED', limit: 10 })).map((a) => a.id)).toEqual(['a2']);
      expect((await repo.list({ status: 'RESOLVED', limit: 10 })).map((a) => a.id)).toEqual(['a1']);
      expect((await repo.list({ limit: 2 })).map((a) => a.id)).toEqual(['a3', 'a2']);
      expect(await repo.find('a1')).toMatchObject({ sensorName: 'Convoyeur préparation 1', conditionSince: at(32) });
      expect(await repo.find('absente')).toBeUndefined();
    });
  });
}
