import { validateEnv } from './env.validation';

const configuracionCompleta = {
  PORT: '3000',
  SQL_SERVER_HOST: 'localhost',
  SQL_SERVER_DATABASE: 'CoworkingReservas',
  SQL_SERVER_USER: 'sa',
  SQL_SERVER_PASSWORD: 'secreto',
  REDIS_URL: 'redis://localhost:6379',
  ENTRA_TENANT_ID: 'tenant-id',
  ENTRA_CLIENT_ID: 'client-id',
};

describe('validateEnv', () => {
  it('acepta una configuración completa y convierte PORT a número', () => {
    const config = validateEnv({ ...configuracionCompleta });

    expect(config.PORT).toBe(3000);
    expect(config.SQL_SERVER_PORT).toBe(1433);
    expect(config.ZONA_HORARIA).toBe('America/Lima');
  });

  it('indica el nombre de PORT cuando falta', () => {
    const { PORT: _omitido, ...sinPuerto } = configuracionCompleta;

    expect(() => validateEnv(sinPuerto)).toThrow(/PORT/);
  });

  it('indica el nombre de la cadena de conexión de Redis cuando falta', () => {
    const { REDIS_URL: _omitido, ...sinRedis } = configuracionCompleta;

    expect(() => validateEnv(sinRedis)).toThrow(/REDIS_URL/);
  });

  it('rechaza un puerto fuera de rango', () => {
    expect(() => validateEnv({ ...configuracionCompleta, PORT: '70000' })).toThrow(
      /PORT/,
    );
  });
});
