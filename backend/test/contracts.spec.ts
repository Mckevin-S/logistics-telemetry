import { InMemoryAlertRepository, InMemoryMeasurementStore } from '../src/adapters/memory/in-memory';
import { alertRepositoryContract, measurementStoreContract } from './contracts';

measurementStoreContract('en mémoire', async () => new InMemoryMeasurementStore());
alertRepositoryContract('en mémoire', async () => new InMemoryAlertRepository());
