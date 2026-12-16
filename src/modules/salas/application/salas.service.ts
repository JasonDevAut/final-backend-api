import { Inject, Injectable } from '@nestjs/common';
import { ErrorDeNegocio } from '../../../shared/errors/error-de-negocio';
import {
  CACHE_PORT,
  CachePort,
  claveDisponibilidad,
  TTL_DISPONIBILIDAD_SEGUNDOS,
} from '../../../shared/cache/cache.port';
import { esFechaValida, inicioDelDia, sumarMinutos } from '../../../shared/time/zona-horaria.util';
import { CambiosSala, IntervaloOcupado, NuevaSala, Sala } from '../domain/sala';
import { ISalasRepository, SALAS_REPOSITORY } from '../domain/salas.repository';

/** Datos de entrada de los casos de uso; los DTOs de presentación cumplen esta forma. */
export interface CrearSalaEntrada {
  nombre: string;
  capacidad: number;
  ubicacion: string;
}

export interface ActualizarSalaEntrada {
  nombre?: string;
  capacidad?: number;
  ubicacion?: string;
}

export interface DisponibilidadSala {
  salaId: number;
  fecha: string;
  ocupados: IntervaloOcupado[];
}

@Injectable()
export class SalasService {
  constructor(
    @Inject(SALAS_REPOSITORY) private readonly repositorio: ISalasRepository,
    @Inject(CACHE_PORT) private readonly cache: CachePort,
  ) {}

  crear(dto: CrearSalaEntrada): Promise<Sala> {
    const datos: NuevaSala = {
      nombre: dto.nombre,
      capacidad: dto.capacidad,
      ubicacion: dto.ubicacion,
    };
    return this.repositorio.crear(datos);
  }

  /** Los usuarios ven solo salas activas; un Admin puede pedir también las inactivas. */
  listar(esAdmin: boolean, incluirInactivas: boolean): Promise<Sala[]> {
    return this.repositorio.listar(esAdmin && incluirInactivas);
  }

  async obtener(id: number): Promise<Sala> {
    const sala = await this.repositorio.buscarPorId(id);
    if (!sala) {
      throw new ErrorDeNegocio(404, `La sala ${id} no existe`);
    }
    return sala;
  }

  async actualizar(id: number, dto: ActualizarSalaEntrada): Promise<Sala> {
    await this.obtener(id);

    const cambios: CambiosSala = {
      nombre: dto.nombre,
      capacidad: dto.capacidad,
      ubicacion: dto.ubicacion,
    };
    return this.repositorio.actualizar(id, cambios);
  }

  async desactivar(id: number): Promise<void> {
    await this.obtener(id);
    await this.repositorio.desactivar(id);
  }

  /**
   * Disponibilidad de una sala en una fecha, con caché (cache-aside).
   * Si la caché no responde, se consulta SQL Server directamente.
   */
  async disponibilidad(id: number, fecha: string): Promise<DisponibilidadSala> {
    if (!esFechaValida(fecha)) {
      throw new ErrorDeNegocio(400, 'La fecha no es válida');
    }
    await this.obtener(id);

    const clave = claveDisponibilidad(id, fecha);
    const enCache = await this.cache.leer<IntervaloOcupado[]>(clave);
    if (enCache) {
      return { salaId: id, fecha, ocupados: enCache };
    }

    const inicio = inicioDelDia(fecha);
    const fin = sumarMinutos(inicio, 24 * 60);
    const ocupados = await this.repositorio.listarOcupados(id, inicio, fin);

    await this.cache.guardar(clave, ocupados, TTL_DISPONIBILIDAD_SEGUNDOS);
    return { salaId: id, fecha, ocupados };
  }
}
