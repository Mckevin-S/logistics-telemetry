/** Tests d'intégration : PostgreSQL et InfluxDB lancés par Testcontainers (Docker requis). */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/test'],
  testMatch: ['**/*.int.spec.ts'],
  testTimeout: 120000,
};
