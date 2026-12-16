import { Inject, Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { ErrorDeNegocio } from '../../../shared/errors/error-de-negocio';
import { formatearLocal } from '../../../shared/time/zona-horaria.util';
import { SQL_POOL } from '../../../infrastructure/database/database.constants';
import { FiltrosReservas, NuevaReservaDatos, Reserva } from '../domain/reserva';
import { IReservasRepository } from '../domain/reservas.repository';

interface FilaReserva {
  Id: number;
  SalaId: number;
  UsuarioId: number;
  FechaInicio: Date;
  FechaFin: Date;
  Proposito: string | null;
  Estado: string;
  CreadoEn: Date;
  CanceladaEn: Date | null;
}

const COLUMNAS = `Id, SalaId, UsuarioId, FechaInicio, FechaFin, Proposito, Estado, CreadoEn, CanceladaEn`;

function mapearFila(fila: FilaReserva): Reserva {
  return {
    id: fila.Id,
    salaId: fila.SalaId,
    usuarioId: fila.UsuarioId,
    fechaInicio: formatearLocal(fila.FechaInicio),
    fechaFin: formatearLocal(fila.FechaFin),
    proposito: fila.Proposito,
    estado: fila.Estado === 'Cancelada' ? 'Cancelada' : 'Activa',
    creadoEn: formatearLocal(fila.CreadoEn),
    canceladaEn: fila.CanceladaEn ? formatearLocal(fila.CanceladaEn) : null,
  };
}

@Injectable()
export class SqlReservasRepository implements IReservasRepository {
  constructor(@Inject(SQL_POOL) private readonly pool: sql.ConnectionPool) {}

  async registrar(datos: NuevaReservaDatos): Promise<number> {
    const resultado = await this.pool
      .request()
      .input('SalaId', sql.Int, datos.salaId)
      .input('UsuarioId', sql.Int, datos.usuarioId)
      .input('FechaInicio', sql.DateTime2(0), datos.inicio)
      .input('FechaFin', sql.DateTime2(0), datos.fin)
      .input('Proposito', sql.NVarChar(200), datos.proposito)
      .output('ReservaId', sql.Int)
      .output('Codigo', sql.Int)
      .execute('dbo.usp_RegistrarReserva');

    const codigo = resultado.output.Codigo as number;

    switch (codigo) {
      case 0:
        return resultado.output.ReservaId as number;
      case 400:
        throw new ErrorDeNegocio(400, 'El horario no cumple las reglas de la reserva');
      case 404:
        throw new ErrorDeNegocio(404, 'La sala no existe');
      case 409:
        throw new ErrorDeNegocio(409, 'horario ocupado: la sala ya tiene una reserva en ese intervalo');
      case 422:
        // El procedimiento devuelve 422; la especificación de salas exige 409 con motivo "sala inactiva".
        throw new ErrorDeNegocio(409, 'sala inactiva: no admite nuevas reservas');
      default:
        throw new Error(`Código inesperado de usp_RegistrarReserva: ${codigo}`);
    }
  }

  async buscarPorId(id: number): Promise<Reserva | null> {
    const resultado = await this.pool
      .request()
      .input('id', sql.Int, id)
      .query<FilaReserva>(`SELECT ${COLUMNAS} FROM dbo.Reservas WHERE Id = @id`);

    const fila = resultado.recordset[0];
    return fila ? mapearFila(fila) : null;
  }

  async listarPorUsuario(usuarioId: number): Promise<Reserva[]> {
    const resultado = await this.pool
      .request()
      .input('usuarioId', sql.Int, usuarioId)
      .query<FilaReserva>(
        `SELECT ${COLUMNAS} FROM dbo.Reservas WHERE UsuarioId = @usuarioId ORDER BY FechaInicio DESC`,
      );

    return resultado.recordset.map(mapearFila);
  }

  async listar(filtros: FiltrosReservas): Promise<Reserva[]> {
    const condiciones: string[] = [];
    const peticion = this.pool.request();

    if (filtros.salaId !== undefined) {
      condiciones.push('SalaId = @salaId');
      peticion.input('salaId', sql.Int, filtros.salaId);
    }
    if (filtros.desde) {
      condiciones.push('FechaFin > @desde');
      peticion.input('desde', sql.DateTime2(0), filtros.desde);
    }
    if (filtros.hastaExclusivo) {
      condiciones.push('FechaInicio < @hasta');
      peticion.input('hasta', sql.DateTime2(0), filtros.hastaExclusivo);
    }

    const where = condiciones.length > 0 ? `WHERE ${condiciones.join(' AND ')}` : '';
    const resultado = await peticion.query<FilaReserva>(
      `SELECT ${COLUMNAS} FROM dbo.Reservas ${where} ORDER BY FechaInicio`,
    );

    return resultado.recordset.map(mapearFila);
  }

  async cancelar(id: number, canceladaEn: Date): Promise<boolean> {
    const resultado = await this.pool
      .request()
      .input('id', sql.Int, id)
      .input('canceladaEn', sql.DateTime2(0), canceladaEn)
      .query(
        `UPDATE dbo.Reservas
         SET Estado = N'Cancelada', CanceladaEn = @canceladaEn
         WHERE Id = @id AND Estado = N'Activa'`,
      );

    return (resultado.rowsAffected[0] ?? 0) > 0;
  }
}
