import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { execSync } from 'child_process';
import type Redis from 'ioredis';
import * as sql from 'mssql';
import { AppModule } from '../src/app.module';
import { JwtStrategy } from '../src/modules/auth/infrastructure/jwt.strategy';
import { configurarApp } from '../src/configurar-app';
import { SQL_POOL } from '../src/infrastructure/database/database.constants';
import { REDIS_CLIENT } from '../src/infrastructure/redis/redis.constants';
import { crearToken, TokenPruebaStrategy } from './token-de-prueba';

/**
 * Prueba opcional: detiene el contenedor de Redis y verifica que la API sigue funcionando
 * con SQL Server (tareas 7.3 y 7.4). Solo se ejecuta con E2E_REDIS_CAIDA=1.
 * Requiere el contenedor 'coworking-redis' (docker compose up).
 */
const ejecutar = process.env.E2E_REDIS_CAIDA === '1' ? describe : describe.skip;

ejecutar('API con Redis caído', () => {
  let app: INestApplication;
  let base: string;
  let pool: sql.ConnectionPool;
  let redis: Redis;
  let idAtlas: number;
  let idUsuario: number;
  const TOKEN_USUARIO = crearToken({ oid: 'e2e-redis-usuario', roles: ['Usuario'], name: 'E2E Redis', preferred_username: 'e2e.redis@prueba.local' });

  async function peticion(metodo: string, ruta: string, cuerpo?: unknown) {
    const respuesta = await fetch(`${base}${ruta}`, {
      method: metodo,
      headers: {
        Authorization: `Bearer ${TOKEN_USUARIO}`,
        ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
    });
    const texto = await respuesta.text();
    return { status: respuesta.status, body: texto ? JSON.parse(texto) : undefined };
  }

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(JwtStrategy).useClass(TokenPruebaStrategy).compile();
    app = modulo.createNestApplication();
    configurarApp(app);
    await app.listen(0, '127.0.0.1');
    base = `http://127.0.0.1:${(app.getHttpServer().address() as { port: number }).port}`;
    pool = app.get<sql.ConnectionPool>(SQL_POOL);
    redis = app.get<Redis>(REDIS_CLIENT);

    const atlas = await pool.request().query<{ Id: number }>("SELECT Id FROM dbo.Salas WHERE Nombre = N'Sala Atlas'");
    idAtlas = atlas.recordset[0].Id;
    const usuario = await peticion('GET', '/api/usuarios/me');
    idUsuario = usuario.body.id;
  });

  afterAll(async () => {
    execSync('docker start coworking-redis', { stdio: 'ignore' });
    if (pool) {
      await pool.request().query(`
        DELETE FROM dbo.Reservas WHERE UsuarioId = ${idUsuario};
        DELETE FROM dbo.Usuarios WHERE EntraObjectId = N'e2e-redis-usuario';
      `);
    }
    await app.close();
  });

  it('con Redis caído, la disponibilidad responde 200 desde SQL Server', async () => {
    execSync('docker stop coworking-redis', { stdio: 'ignore' });

    const r = await peticion('GET', `/api/salas/${idAtlas}/disponibilidad?fecha=2027-02-02`);

    expect(r.status).toBe(200);
    expect(r.body.ocupados).toEqual([]);
  });

  it('con Redis caído, registrar una reserva responde 201 aunque falle la invalidación', async () => {
    const r = await peticion('POST', '/api/reservas', {
      salaId: idAtlas,
      fechaInicio: '2027-02-02T10:00:00-05:00',
      fechaFin: '2027-02-02T11:00:00-05:00',
      proposito: 'E2E Redis caído',
    });

    expect(r.status).toBe(201);
  });

  it('al volver Redis, la caché se vuelve a llenar', async () => {
    execSync('docker start coworking-redis', { stdio: 'ignore' });
    await new Promise((resolver) => setTimeout(resolver, 3000));

    await redis.del(`disponibilidad:${idAtlas}:2027-02-02`);
    const r = await peticion('GET', `/api/salas/${idAtlas}/disponibilidad?fecha=2027-02-02`);

    expect(r.body.ocupados).toHaveLength(1);
    expect(await redis.exists(`disponibilidad:${idAtlas}:2027-02-02`)).toBe(1);
  });
});
