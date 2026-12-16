/** Configuración de pruebas end-to-end: requieren SQL Server y Redis levantados (docker compose up). */
module.exports = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testRegex: '.*\\.e2e-spec\\.ts$',
  transform: {
    '^.+\\.(t|j)s$': ['ts-jest', { tsconfig: { rootDir: '.' } }],
  },
  setupFiles: ['reflect-metadata'],
  testEnvironment: 'node',
  testTimeout: 60000,
};
