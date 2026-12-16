import { ErrorDeNegocio } from '../../../shared/errors/error-de-negocio';
import { CachePort } from '../../../shared/cache/cache.port';
import { IntervaloOcupado, Sala } from '../domain/sala';
import { ISalasRepository } from '../domain/salas.repository';
import { SalasService } from './salas.service';

const salaAtlas: Sala = { id: 1, nombre: 'Sala Atlas', capacidad: 8, ubicacion: 'Piso 2', activa: true };
const salaInactiva: Sala = { ...salaAtlas, id: 2, nombre: 'Sala Delta', activa: false };

const ocupadosPorDefecto: IntervaloOcupado[] = [
  { inicio: '2026-12-14T09:00:00', fin: '2026-12-14T10:00:00' },
];

function crearRepositorioFalso() {
  return {
    listar: jest.fn(async (incluirInactivas: boolean): Promise<Sala[]> =>
      incluirInactivas ? [salaAtlas, salaInactiva] : [salaAtlas],
    ),
    buscarPorId: jest.fn(
      async (id: number): Promise<Sala | null> =>
        [salaAtlas, salaInactiva].find((s) => s.id === id) ?? null,
    ),
    desactivar: jest.fn(async (_id: number): Promise<void> => undefined),
    listarOcupados: jest.fn(
      async (_salaId: number, _inicio: Date, _fin: Date): Promise<IntervaloOcupado[]> =>
        ocupadosPorDefecto,
    ),
  };
}

function crearCacheFalsa() {
  const almacen = new Map<string, unknown>();
  const cache = {
    leer: jest.fn(async (clave: string) => (almacen.has(clave) ? almacen.get(clave) : null)),
    guardar: jest.fn(async (clave: string, valor: unknown, _ttl: number) => {
      almacen.set(clave, valor);
    }),
    invalidar: jest.fn(async (clave: string) => {
      almacen.delete(clave);
    }),
  };
  return { almacen, cache };
}

describe('SalasService', () => {
  let repositorio: ReturnType<typeof crearRepositorioFalso>;
  let cache: ReturnType<typeof crearCacheFalsa>;
  let servicio: SalasService;

  beforeEach(() => {
    repositorio = crearRepositorioFalso();
    cache = crearCacheFalsa();
    servicio = new SalasService(
      repositorio as unknown as ISalasRepository,
      cache.cache as unknown as CachePort,
    );
  });

  it('un usuario no ve salas inactivas aunque pida incluirInactivas', async () => {
    const salas = await servicio.listar(false, true);

    expect(repositorio.listar).toHaveBeenCalledWith(false);
    expect(salas).toEqual([salaAtlas]);
  });

  it('un admin puede listar salas inactivas', async () => {
    const salas = await servicio.listar(true, true);

    expect(repositorio.listar).toHaveBeenCalledWith(true);
    expect(salas).toHaveLength(2);
  });

  it('lanza 404 si la sala no existe', async () => {
    await expect(servicio.obtener(999)).rejects.toThrow(ErrorDeNegocio);
  });

  it('rechaza una fecha inexistente en la disponibilidad', async () => {
    await expect(servicio.disponibilidad(1, '2026-02-30')).rejects.toThrow(ErrorDeNegocio);
  });

  it('en disponibilidad, un acierto de caché no consulta SQL Server', async () => {
    const enCache: IntervaloOcupado[] = [{ inicio: '2026-12-14T14:00:00', fin: '2026-12-14T15:00:00' }];
    cache.almacen.set('disponibilidad:1:2026-12-14', enCache);

    const resultado = await servicio.disponibilidad(1, '2026-12-14');

    expect(resultado.ocupados).toEqual(enCache);
    expect(repositorio.listarOcupados).not.toHaveBeenCalled();
  });

  it('en disponibilidad, un fallo de caché consulta SQL y guarda el resultado con TTL de 300 s', async () => {
    const resultado = await servicio.disponibilidad(1, '2026-12-14');

    expect(repositorio.listarOcupados).toHaveBeenCalledTimes(1);
    expect(resultado.ocupados).toEqual(ocupadosPorDefecto);
    expect(cache.cache.guardar).toHaveBeenCalledWith(
      'disponibilidad:1:2026-12-14',
      ocupadosPorDefecto,
      300,
    );
  });

  it('desactivar marca la sala sin borrarla físicamente', async () => {
    await servicio.desactivar(1);

    expect(repositorio.desactivar).toHaveBeenCalledWith(1);
  });
});
