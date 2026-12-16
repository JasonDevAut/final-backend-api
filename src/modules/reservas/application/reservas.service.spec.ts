import { ErrorDeNegocio } from '../../../shared/errors/error-de-negocio';
import { CachePort } from '../../../shared/cache/cache.port';
import {
  ahoraLocal,
  formatearLocal,
  sumarMinutos,
} from '../../../shared/time/zona-horaria.util';
import { Usuario } from '../../usuarios/domain/usuario';
import { IReservasRepository } from '../domain/reservas.repository';
import { ReservasService } from './reservas.service';
import { Reserva } from '../domain/reserva';

const usuarioDueno: Usuario = { id: 10, entraObjectId: 'oid-1', correo: 'a@x.com', nombre: 'A', rol: 'Usuario' };
const otroUsuario: Usuario = { id: 20, entraObjectId: 'oid-2', correo: 'b@x.com', nombre: 'B', rol: 'Usuario' };

function reservaFutura(overrides: Partial<Reserva> = {}): Reserva {
  return {
    id: 5,
    salaId: 1,
    usuarioId: usuarioDueno.id,
    fechaInicio: '2099-01-18T10:00:00',
    fechaFin: '2099-01-18T11:00:00',
    proposito: null,
    estado: 'Activa',
    creadoEn: '2026-12-12T08:00:00',
    canceladaEn: null,
    ...overrides,
  };
}

function crearServicio(reserva: Reserva | null) {
  const repositorio = {
    registrar: jest.fn(async () => 5),
    buscarPorId: jest.fn(async () => reserva),
    listarPorUsuario: jest.fn(async () => []),
    listar: jest.fn(async () => []),
    cancelar: jest.fn(async () => true),
  } satisfies IReservasRepository;

  const cache = {
    invalidar: jest.fn(async () => undefined),
    leer: jest.fn(),
    guardar: jest.fn(),
  };

  const servicio = new ReservasService(
    repositorio as unknown as IReservasRepository,
    cache as unknown as CachePort,
    'America/Lima',
  );

  return { servicio, repositorio, cache };
}

describe('ReservasService: cancelación', () => {
  it('un usuario no puede cancelar una reserva ajena', async () => {
    const { servicio } = crearServicio(reservaFutura());

    await expect(servicio.cancelar(5, otroUsuario, false)).rejects.toThrow(ErrorDeNegocio);
  });

  it('un usuario no puede consultar una reserva ajena', async () => {
    const { servicio } = crearServicio(reservaFutura());

    await expect(servicio.obtener(5, otroUsuario, false)).rejects.toThrow(ErrorDeNegocio);
  });

  it('un admin puede consultar cualquier reserva', async () => {
    const { servicio } = crearServicio(reservaFutura());

    await expect(servicio.obtener(5, otroUsuario, true)).resolves.toBeDefined();
  });

  it('una reserva ya cancelada no puede volver a cancelarse', async () => {
    const { servicio } = crearServicio(reservaFutura({ estado: 'Cancelada', canceladaEn: '2026-12-12T08:30:00' }));

    await expect(servicio.cancelar(5, usuarioDueno, false)).rejects.toThrow(ErrorDeNegocio);
  });

  it('un usuario no puede cancelar con menos de 1 hora de anticipación', async () => {
    const inicio = sumarMinutos(ahoraLocal('America/Lima'), 30);
    const reservaCercana = reservaFutura({
      fechaInicio: formatearLocal(inicio),
      fechaFin: formatearLocal(sumarMinutos(inicio, 60)),
    });
    const { servicio, repositorio } = crearServicio(reservaCercana);

    await expect(servicio.cancelar(5, usuarioDueno, false)).rejects.toThrow(ErrorDeNegocio);
    expect(repositorio.cancelar).not.toHaveBeenCalled();
  });

  it('un admin puede cancelar aunque falte menos de 1 hora', async () => {
    const inicio = sumarMinutos(ahoraLocal('America/Lima'), 10);
    const reservaCercana = reservaFutura({
      fechaInicio: formatearLocal(inicio),
      fechaFin: formatearLocal(sumarMinutos(inicio, 60)),
    });
    const { servicio, repositorio } = crearServicio(reservaCercana);

    await servicio.cancelar(5, otroUsuario, true);

    expect(repositorio.cancelar).toHaveBeenCalledTimes(1);
  });

  it('tras cancelar, invalida la caché de disponibilidad del día', async () => {
    const { servicio, cache } = crearServicio(reservaFutura());

    await servicio.cancelar(5, usuarioDueno, true);

    expect(cache.invalidar).toHaveBeenCalledWith('disponibilidad:1:2099-01-18');
  });
});

describe('ReservasService: creación', () => {
  it('tras registrar, invalida la caché de disponibilidad de la sala y día', async () => {
    const { servicio, cache } = crearServicio(reservaFutura());

    await servicio.crear(
      { salaId: 1, fechaInicio: '2099-01-18T10:00:00-05:00', fechaFin: '2099-01-18T11:00:00-05:00' },
      usuarioDueno,
    );

    expect(cache.invalidar).toHaveBeenCalledWith('disponibilidad:1:2099-01-18');
  });
});
