import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type Redis from 'ioredis';
import * as sql from 'mssql';
import { AppModule } from '../src/app.module';
import { JwtStrategy } from '../src/modules/auth/infrastructure/jwt.strategy';
import { configurarApp } from '../src/configurar-app';
import { SQL_POOL } from '../src/infrastructure/database/database.constants';
import { REDIS_CLIENT } from '../src/infrastructure/redis/redis.constants';
import { crearToken, TokenPruebaStrategy } from './token-de-prueba';

type Respuesta = { status: number; body: any };

const TOKEN_ADMIN = crearToken({ oid: 'e2e-admin', roles: ['Admin'], name: 'E2E Admin', preferred_username: 'e2e.admin@prueba.local' });
const TOKEN_USUARIO = crearToken({ oid: 'e2e-usuario', roles: ['Usuario'], name: 'E2E Usuario', preferred_username: 'e2e.usuario@prueba.local' });
const TOKEN_OTRO = crearToken({ oid: 'e2e-otro', roles: ['Usuario'], name: 'E2E Otro', preferred_username: 'e2e.otro@prueba.local' });
const TOKEN_SIN_ROL = crearToken({ oid: 'e2e-sinrol', roles: [], name: 'E2E Sin Rol', preferred_username: 'e2e.sinrol@prueba.local' });

describe('API de reservas (end-to-end con SQL Server y Redis reales)', () => {
  let app: INestApplication;
  let base: string;
  let pool: sql.ConnectionPool;
  let redis: Redis;

  let idAtlas: number;
  let idBoreal: number;
  let idDelta: number;
  let idSalaCreada: number;
  let idReservaCancelable: number;

  async function peticion(
    metodo: string,
    ruta: string,
    token?: string,
    cuerpo?: unknown,
  ): Promise<Respuesta> {
    const cabeceras: Record<string, string> = {};
    if (token) cabeceras.Authorization = `Bearer ${token}`;
    if (cuerpo !== undefined) cabeceras['Content-Type'] = 'application/json';

    const respuesta = await fetch(`${base}${ruta}`, {
      method: metodo,
      headers: cabeceras,
      body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
    });
    const texto = await respuesta.text();
    let body: unknown = texto;
    try {
      body = texto ? JSON.parse(texto) : undefined;
    } catch {
      body = texto;
    }
    return { status: respuesta.status, body };
  }

  beforeAll(async () => {
    const modulo = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(JwtStrategy)
      .useClass(TokenPruebaStrategy)
      .compile();

    app = modulo.createNestApplication();
    configurarApp(app);
    await app.listen(0, '127.0.0.1');
    const direccion = app.getHttpServer().address() as { port: number };
    base = `http://127.0.0.1:${direccion.port}`;

    pool = app.get<sql.ConnectionPool>(SQL_POOL);
    redis = app.get<Redis>(REDIS_CLIENT);

    const salas = await pool.request().query<{ Id: number; Nombre: string }>(
      'SELECT Id, Nombre FROM dbo.Salas',
    );
    const id = (nombre: string) => salas.recordset.find((s) => s.Nombre === nombre)!.Id;
    idAtlas = id('Sala Atlas');
    idBoreal = id('Sala Boreal');
    idDelta = id('Sala Delta');
  });

  afterAll(async () => {
    if (!pool) return;
    // Limpieza de datos creados por estas pruebas; la carga inicial no se toca.
    await pool.request().query(`
      DELETE FROM dbo.Reservas WHERE Proposito LIKE N'E2E%';
      DELETE FROM dbo.Usuarios WHERE EntraObjectId LIKE N'e2e-%';
      DELETE FROM dbo.Salas WHERE Nombre LIKE N'E2E%';
    `);
    await app.close();
  });

  describe('autenticación y roles', () => {
    it('GET /health es público', async () => {
      const r = await peticion('GET', '/health');
      expect(r.status).toBe(200);
    });

    it('una ruta protegida sin token responde 401', async () => {
      const r = await peticion('GET', '/api/salas');
      expect(r.status).toBe(401);
    });

    it('un usuario sin rol de aplicación responde 403', async () => {
      const r = await peticion('GET', '/api/salas', TOKEN_SIN_ROL);
      expect(r.status).toBe(403);
    });

    it('un usuario con rol Usuario no puede crear salas (403)', async () => {
      const r = await peticion('POST', '/api/salas', TOKEN_USUARIO, {
        nombre: 'E2E Intento', capacidad: 4, ubicacion: 'Piso 1',
      });
      expect(r.status).toBe(403);
    });
  });

  describe('usuarios', () => {
    it('GET /api/usuarios/me crea el usuario local en el primer acceso y reutiliza el registro', async () => {
      const primero = await peticion('GET', '/api/usuarios/me', TOKEN_USUARIO);
      const segundo = await peticion('GET', '/api/usuarios/me', TOKEN_USUARIO);

      expect(primero.status).toBe(200);
      expect(primero.body.rol).toBe('Usuario');
      expect(segundo.body.id).toBe(primero.body.id);
    });

    it('GET /api/usuarios lo puede ver el Admin y no el Usuario', async () => {
      const admin = await peticion('GET', '/api/usuarios', TOKEN_ADMIN);
      const usuario = await peticion('GET', '/api/usuarios', TOKEN_USUARIO);

      expect(admin.status).toBe(200);
      expect(Array.isArray(admin.body)).toBe(true);
      expect(usuario.status).toBe(403);
    });
  });

  describe('salas', () => {
    it('un usuario solo ve salas activas (Sala Delta está inactiva)', async () => {
      const r = await peticion('GET', '/api/salas', TOKEN_USUARIO);
      const nombres = r.body.map((s: { nombre: string }) => s.nombre);

      expect(r.status).toBe(200);
      expect(nombres).not.toContain('Sala Delta');
      expect(nombres).toContain('Sala Atlas');
    });

    it('un admin puede listar salas inactivas con incluirInactivas=true', async () => {
      const r = await peticion('GET', '/api/salas?incluirInactivas=true', TOKEN_ADMIN);
      const nombres = r.body.map((s: { nombre: string }) => s.nombre);

      expect(nombres).toContain('Sala Delta');
    });

    it('un usuario que pide incluirInactivas no recibe salas inactivas', async () => {
      const r = await peticion('GET', '/api/salas?incluirInactivas=true', TOKEN_USUARIO);
      const nombres = r.body.map((s: { nombre: string }) => s.nombre);

      expect(nombres).not.toContain('Sala Delta');
    });

    it('crear una sala con nombre duplicado responde 409', async () => {
      const r = await peticion('POST', '/api/salas', TOKEN_ADMIN, {
        nombre: 'Sala Atlas', capacidad: 5, ubicacion: 'Piso 2',
      });
      expect(r.status).toBe(409);
    });

    it('un admin crea una sala válida (201) y se puede consultar', async () => {
      const creada = await peticion('POST', '/api/salas', TOKEN_ADMIN, {
        nombre: 'E2E Sala Prueba', capacidad: 5, ubicacion: 'Piso 9',
      });
      expect(creada.status).toBe(201);
      expect(creada.body.activa).toBe(true);
      idSalaCreada = creada.body.id;

      const consulta = await peticion('GET', `/api/salas/${idSalaCreada}`, TOKEN_USUARIO);
      expect(consulta.body.nombre).toBe('E2E Sala Prueba');
    });

    it('la validación de DTO rechaza capacidad 0 y campos no declarados (400)', async () => {
      const capacidadCero = await peticion('POST', '/api/salas', TOKEN_ADMIN, {
        nombre: 'E2E Cero', capacidad: 0, ubicacion: 'Piso 1',
      });
      const campoExtra = await peticion('POST', '/api/salas', TOKEN_ADMIN, {
        nombre: 'E2E Extra', capacidad: 3, ubicacion: 'Piso 1', color: 'rojo',
      });

      expect(capacidadCero.status).toBe(400);
      expect(campoExtra.status).toBe(400);
    });

    it('un admin actualiza la capacidad (PATCH 200)', async () => {
      const r = await peticion('PATCH', `/api/salas/${idSalaCreada}`, TOKEN_ADMIN, { capacidad: 12 });
      expect(r.status).toBe(200);
      expect(r.body.capacidad).toBe(12);
    });

    it('un admin desactiva la sala (DELETE 204) y deja de aparecer para usuarios', async () => {
      const borrar = await peticion('DELETE', `/api/salas/${idSalaCreada}`, TOKEN_ADMIN);
      const lista = await peticion('GET', '/api/salas', TOKEN_USUARIO);

      expect(borrar.status).toBe(204);
      expect(lista.body.map((s: { id: number }) => s.id)).not.toContain(idSalaCreada);
    });

    it('una sala inexistente responde 404', async () => {
      const r = await peticion('GET', '/api/salas/999999', TOKEN_USUARIO);
      expect(r.status).toBe(404);
    });
  });

  describe('disponibilidad y caché en Redis', () => {
    const fecha = '2027-01-18';
    const clave = () => `disponibilidad:${idAtlas}:${fecha}`;

    it('devuelve los intervalos ocupados sembrados (09:00-10:00 y 11:00-12:30)', async () => {
      const r = await peticion('GET', `/api/salas/${idAtlas}/disponibilidad?fecha=${fecha}`, TOKEN_USUARIO);

      expect(r.status).toBe(200);
      expect(r.body.ocupados).toEqual([
        { inicio: '2027-01-18T09:00:00', fin: '2027-01-18T10:00:00' },
        { inicio: '2027-01-18T11:00:00', fin: '2027-01-18T12:30:00' },
      ]);
    });

    it('la primera consulta guarda el resultado en Redis con TTL de 300 s', async () => {
      await redis.del(clave());
      await peticion('GET', `/api/salas/${idAtlas}/disponibilidad?fecha=${fecha}`, TOKEN_USUARIO);

      const existe = await redis.exists(clave());
      const ttl = await redis.ttl(clave());

      expect(existe).toBe(1);
      expect(ttl).toBeGreaterThan(0);
      expect(ttl).toBeLessThanOrEqual(300);
    });

    it('una fecha inexistente como 2026-02-30 responde 400', async () => {
      const r = await peticion('GET', `/api/salas/${idAtlas}/disponibilidad?fecha=2026-02-30`, TOKEN_USUARIO);
      expect(r.status).toBe(400);
    });
  });

  describe('reservas', () => {
    let idReserva: number;

    it('un usuario reserva con fecha ISO con offset y la API la guarda en hora local (201)', async () => {
      const r = await peticion('POST', '/api/reservas', TOKEN_USUARIO, {
        salaId: idBoreal,
        fechaInicio: '2027-01-25T10:00:00-05:00',
        fechaFin: '2027-01-25T11:00:00-05:00',
        proposito: 'E2E reunión de equipo',
      });

      expect(r.status).toBe(201);
      expect(r.body.fechaInicio).toBe('2027-01-25T10:00:00');
      expect(r.body.estado).toBe('Activa');
      idReserva = r.body.id;
    });

    it('registrar una reserva invalida la caché de disponibilidad del día', async () => {
      const clave = `disponibilidad:${idBoreal}:2027-01-25`;
      await peticion('GET', `/api/salas/${idBoreal}/disponibilidad?fecha=2027-01-25`, TOKEN_USUARIO);
      expect(await redis.exists(clave)).toBe(1);

      await peticion('POST', '/api/reservas', TOKEN_OTRO, {
        salaId: idBoreal,
        fechaInicio: '2027-01-25T14:00:00-05:00',
        fechaFin: '2027-01-25T15:00:00-05:00',
        proposito: 'E2E invalidación',
      });

      expect(await redis.exists(clave)).toBe(0);
    });

    it('la disponibilidad refleja la nueva reserva tras invalidar la caché', async () => {
      const r = await peticion('GET', `/api/salas/${idBoreal}/disponibilidad?fecha=2027-01-25`, TOKEN_USUARIO);
      expect(r.body.ocupados).toEqual([
        { inicio: '2027-01-25T10:00:00', fin: '2027-01-25T11:00:00' },
        { inicio: '2027-01-25T14:00:00', fin: '2027-01-25T15:00:00' },
      ]);
    });

    it('un solapamiento responde 409 con motivo "horario ocupado"', async () => {
      const r = await peticion('POST', '/api/reservas', TOKEN_OTRO, {
        salaId: idBoreal,
        fechaInicio: '2027-01-25T10:30:00-05:00',
        fechaFin: '2027-01-25T11:30:00-05:00',
      });

      expect(r.status).toBe(409);
      expect(r.body.message).toContain('horario ocupado');
    });

    it('reservar una sala inactiva responde 409 con motivo "sala inactiva"', async () => {
      const r = await peticion('POST', '/api/reservas', TOKEN_USUARIO, {
        salaId: idDelta,
        fechaInicio: '2027-01-25T10:00:00-05:00',
        fechaFin: '2027-01-25T11:00:00-05:00',
      });

      expect(r.status).toBe(409);
      expect(r.body.message).toContain('sala inactiva');
    });

    it('las reglas de horario responden 400 (duración, franja, pasado)', async () => {
      const casos = [
        { fechaInicio: '2027-01-25T10:00:00-05:00', fechaFin: '2027-01-25T10:15:00-05:00', motivo: 'mínima' },
        { fechaInicio: '2027-01-25T08:00:00-05:00', fechaFin: '2027-01-25T13:00:00-05:00', motivo: 'máxima 4 horas' },
        { fechaInicio: '2027-01-25T21:30:00-05:00', fechaFin: '2027-01-25T22:30:00-05:00', motivo: 'fuera de horario' },
        { fechaInicio: '2020-01-01T10:00:00-05:00', fechaFin: '2020-01-01T11:00:00-05:00', motivo: 'pasado' },
      ];

      for (const caso of casos) {
        const { motivo, ...fechas } = caso;
        const r = await peticion('POST', '/api/reservas', TOKEN_USUARIO, { salaId: idBoreal, ...fechas });
        expect({ caso: motivo, status: r.status }).toEqual({ caso: motivo, status: 400 });
      }
    });

    it('GET /api/reservas/mias incluye la reserva del usuario', async () => {
      const r = await peticion('GET', '/api/reservas/mias', TOKEN_USUARIO);
      expect(r.body.map((x: { id: number }) => x.id)).toContain(idReserva);
    });

    it('otro usuario no puede consultar la reserva ajena (403)', async () => {
      const r = await peticion('GET', `/api/reservas/${idReserva}`, TOKEN_OTRO);
      expect(r.status).toBe(403);
    });

    it('el admin ve las reservas de una sala con GET /api/reservas?salaId=', async () => {
      const r = await peticion('GET', `/api/reservas?salaId=${idBoreal}`, TOKEN_ADMIN);
      expect(r.status).toBe(200);
      expect(r.body.map((x: { id: number }) => x.id)).toContain(idReserva);
    });

    it('un usuario no puede listar todas las reservas (403)', async () => {
      const r = await peticion('GET', '/api/reservas', TOKEN_USUARIO);
      expect(r.status).toBe(403);
    });

    it('otro usuario no puede cancelar una reserva ajena (403)', async () => {
      const r = await peticion('PATCH', `/api/reservas/${idReserva}/cancelar`, TOKEN_OTRO);
      expect(r.status).toBe(403);
    });

    it('cancelar cambia el estado a Cancelada sin borrar la fila (200)', async () => {
      const r = await peticion('PATCH', `/api/reservas/${idReserva}/cancelar`, TOKEN_USUARIO);

      expect(r.status).toBe(200);
      expect(r.body.estado).toBe('Cancelada');
      expect(r.body.canceladaEn).not.toBeNull();
    });

    it('cancelar dos veces responde 409', async () => {
      const r = await peticion('PATCH', `/api/reservas/${idReserva}/cancelar`, TOKEN_USUARIO);
      expect(r.status).toBe(409);
    });

    it('tras cancelar, el mismo horario queda libre y se puede reservar de nuevo (201)', async () => {
      const r = await peticion('POST', '/api/reservas', TOKEN_OTRO, {
        salaId: idBoreal,
        fechaInicio: '2027-01-25T10:00:00-05:00',
        fechaFin: '2027-01-25T11:00:00-05:00',
        proposito: 'E2E horario liberado',
      });

      expect(r.status).toBe(201);
      idReservaCancelable = r.body.id;
    });

    it('un admin cancela cualquier reserva sin restricción de anticipación', async () => {
      const r = await peticion('PATCH', `/api/reservas/${idReservaCancelable}/cancelar`, TOKEN_ADMIN);
      expect(r.status).toBe(200);
      expect(r.body.estado).toBe('Cancelada');
    });
  });
});
