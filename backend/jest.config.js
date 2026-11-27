/** Tests unitaires, de propriétés et d'API (adaptateurs en mémoire) : aucun service externe. */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src', '<rootDir>/test'],
  testMatch: ['**/*.spec.ts'],
  testPathIgnorePatterns: ['\\.int\\.spec\\.ts$'],
  collectCoverageFrom: ['src/**/*.ts', '!src/main.ts', '!src/simulator/run.ts'],
};
