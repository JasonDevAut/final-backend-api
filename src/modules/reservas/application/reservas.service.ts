import { Inject, Injectable } from '@nestjs/common';
import { ErrorDeNegocio } from '../../../shared/errors/error-de-negocio';
import {
  CACHE_PORT,
  CachePort,
  claveDisponibilidad,
} from '../../../shared/cache/cache.port';
import {
  aHoraLocal,
  ahoraLocal,
  esFechaValida,
  fechaDeDia,
  inicioDelDia,
  parsearLocal,
  sumarMinutos,
  ZONA_HORARIA,
} from '../../../shared/time/zona-horaria.util';
import { Usuario } from '../../usuarios/domain/usuario';
import { Reserva } from '../domain/reserva';
import { IReservasRepository, RESERVAS_REPOSITORY } from '../domain/reservas.repository';
import { validarHorarioReserva, validarVentanaCancelacion } from '../domain/reglas-reserva';

/** Datos de entrada del caso de uso de creación; el DTO de presentación cumple esta forma. */
export interface CrearReservaEntrada {
  salaId: number;
  fechaInicio: string;
  fechaFin: string;
  proposito?: string;
}

/** Filtros del listado de administración. Las fechas son 'YYYY-MM-DD'. */
export interface FiltrosListadoReservas {
  salaId?: number;
  desde?: string;
  hasta?: string;
}

@Injectable()
export class ReservasService {
  constructor(
    @Inject(RESERVAS_REPOSITORY) private readonly repositorio: IReservasRepository,
    @Inject(CACHE_PORT) private readonly cache: CachePort,
    @Inject(ZONA_HORARIA) private readonly zonaHoraria: string,
  ) {}

  async crear(dto: CrearReservaEntrada, usuario: Usuario): Promise<Reserva> {
    const inicioUtc = new Date(dto.fechaInicio);
    const finUtc = new Date(dto.fechaFin);
    if (Number.isNaN(inicioUtc.getTime()) || Number.isNaN(finUtc.getTime())) {
      throw new ErrorDeNegocio(400, 'Las fechas no son válidas');
    }

    const inicio = aHoraLocal(inicioUtc, this.zonaHoraria);
    const fin = aHoraLocal(finUtc, this.zonaHoraria);
    validarHorarioReserva(inicio, fin, ahoraLocal(this.zonaHoraria));

    const id = await this.repositorio.registrar({
      salaId: dto.salaId,
      usuarioId: usuario.id,
      inicio,
      fin,
      proposito: dto.proposito ?? null,
    });

    await this.invalidarDisponibilidad(dto.salaId, inicio);

    return this.obtener(id);
  }

  async obtener(id: number, usuario?: Usuario, esAdmin = false): Promise<Reserva> {
    const reserva = await this.repositorio.buscarPorId(id);
    if (!reserva) {
      throw new ErrorDeNegocio(404, `La reserva ${id} no existe`);
    }

    if (usuario && !esAdmin && reserva.usuarioId !== usuario.id) {
      throw new ErrorDeNegocio(403, 'No puede consultar una reserva ajena');
    }

    return reserva;
  }

  listarMias(usuario: Usuario): Promise<Reserva[]> {
    return this.repositorio.listarPorUsuario(usuario.id);
  }

  listar(filtros: FiltrosListadoReservas): Promise<Reserva[]> {
    for (const fecha of [filtros.desde, filtros.hasta]) {
      if (fecha !== undefined && !esFechaValida(fecha)) {
        throw new ErrorDeNegocio(400, `La fecha ${fecha} no es válida`);
      }
    }

    return this.repositorio.listar({
      salaId: filtros.salaId,
      desde: filtros.desde ? inicioDelDia(filtros.desde) : undefined,
      hastaExclusivo: filtros.hasta
        ? sumarMinutos(inicioDelDia(filtros.hasta), 24 * 60)
        : undefined,
    });
  }

  async cancelar(id: number, usuario: Usuario, esAdmin: boolean): Promise<Reserva> {
    const reserva = await this.obtener(id, usuario, esAdmin);

    if (reserva.estado !== 'Activa') {
      throw new ErrorDeNegocio(409, 'La reserva ya está cancelada');
    }

    const ahora = ahoraLocal(this.zonaHoraria);
    if (!esAdmin) {
      validarVentanaCancelacion(parsearLocal(reserva.fechaInicio), ahora);
    }

    const cancelada = await this.repositorio.cancelar(id, ahora);
    if (!cancelada) {
      throw new ErrorDeNegocio(409, 'La reserva ya está cancelada');
    }

    await this.invalidarDisponibilidad(reserva.salaId, parsearLocal(reserva.fechaInicio));

    return this.obtener(id);
  }

  /** Tras cada escritura, la disponibilidad del día cambia: se elimina la clave de caché. */
  private invalidarDisponibilidad(salaId: number, inicioLocal: Date): Promise<void> {
    return this.cache.invalidar(claveDisponibilidad(salaId, fechaDeDia(inicioLocal)));
  }
}
