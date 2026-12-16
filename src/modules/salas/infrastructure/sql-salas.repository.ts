import { Inject, Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { ErrorDeNegocio } from '../../../shared/errors/error-de-negocio';
import { SQL_POOL } from '../../../infrastructure/database/database.constants';
import { formatearLocal } from '../../../shared/time/zona-horaria.util';
import { CambiosSala, IntervaloOcupado, NuevaSala, Sala } from '../domain/sala';
import { ISalasRepository } from '../domain/salas.repository';

/** Código de SQL Server para violación de restricción UNIQUE. */
const ERROR_CLAVE_DUPLICADA = [2601, 2627];

interface FilaSala {
  Id: number;
  Nombre: string;
  Capacidad: number;
  Ubicacion: string;
  Activa: boolean;
}

function mapearSala(fila: FilaSala): Sala {
  return {
    id: fila.Id,
    nombre: fila.Nombre,
    capacidad: fila.Capacidad,
    ubicacion: fila.Ubicacion,
    activa: Boolean(fila.Activa),
  };
}

@Injectable()
export class SqlSalasRepository implements ISalasRepository {
  constructor(@Inject(SQL_POOL) private readonly pool: sql.ConnectionPool) {}

  async listar(incluirInactivas: boolean): Promise<Sala[]> {
    const filtro = incluirInactivas ? '' : 'WHERE Activa = 1';
    const resultado = await this.pool
      .request()
      .query<FilaSala>(
        `SELECT Id, Nombre, Capacidad, Ubicacion, Activa FROM dbo.Salas ${filtro} ORDER BY Nombre`,
      );

    return resultado.recordset.map(mapearSala);
  }

  async buscarPorId(id: number): Promise<Sala | null> {
    const resultado = await this.pool
      .request()
      .input('id', sql.Int, id)
      .query<FilaSala>(
        'SELECT Id, Nombre, Capacidad, Ubicacion, Activa FROM dbo.Salas WHERE Id = @id',
      );

    const fila = resultado.recordset[0];
    return fila ? mapearSala(fila) : null;
  }

  async crear(datos: NuevaSala): Promise<Sala> {
    try {
      const resultado = await this.pool
        .request()
        .input('nombre', sql.NVarChar(100), datos.nombre)
        .input('capacidad', sql.Int, datos.capacidad)
        .input('ubicacion', sql.NVarChar(150), datos.ubicacion)
        .query<FilaSala>(
          `INSERT INTO dbo.Salas (Nombre, Capacidad, Ubicacion, Activa)
           OUTPUT INSERTED.Id, INSERTED.Nombre, INSERTED.Capacidad, INSERTED.Ubicacion, INSERTED.Activa
           VALUES (@nombre, @capacidad, @ubicacion, 1)`,
        );

      return mapearSala(resultado.recordset[0]);
    } catch (error: unknown) {
      this.traducirDuplicado(error, datos.nombre);
    }
  }

  async actualizar(id: number, cambios: CambiosSala): Promise<Sala> {
    const asignaciones: string[] = [];
    const peticion = this.pool.request().input('id', sql.Int, id);

    if (cambios.nombre !== undefined) {
      asignaciones.push('Nombre = @nombre');
      peticion.input('nombre', sql.NVarChar(100), cambios.nombre);
    }
    if (cambios.capacidad !== undefined) {
      asignaciones.push('Capacidad = @capacidad');
      peticion.input('capacidad', sql.Int, cambios.capacidad);
    }
    if (cambios.ubicacion !== undefined) {
      asignaciones.push('Ubicacion = @ubicacion');
      peticion.input('ubicacion', sql.NVarChar(150), cambios.ubicacion);
    }

    try {
      if (asignaciones.length > 0) {
        await peticion.query(
          `UPDATE dbo.Salas SET ${asignaciones.join(', ')} WHERE Id = @id`,
        );
      }
    } catch (error: unknown) {
      this.traducirDuplicado(error, cambios.nombre ?? '');
    }

    const actualizada = await this.buscarPorId(id);
    if (!actualizada) {
      throw new ErrorDeNegocio(404, 'La sala no existe');
    }
    return actualizada;
  }

  async desactivar(id: number): Promise<void> {
    await this.pool
      .request()
      .input('id', sql.Int, id)
      .query('UPDATE dbo.Salas SET Activa = 0 WHERE Id = @id');
  }

  async listarOcupados(
    salaId: number,
    inicioDia: Date,
    finDia: Date,
  ): Promise<IntervaloOcupado[]> {
    const resultado = await this.pool
      .request()
      .input('salaId', sql.Int, salaId)
      .input('inicioDia', sql.DateTime2(0), inicioDia)
      .input('finDia', sql.DateTime2(0), finDia)
      .query<{ FechaInicio: Date; FechaFin: Date }>(
        `SELECT FechaInicio, FechaFin
         FROM dbo.Reservas
         WHERE SalaId = @salaId
           AND Estado = N'Activa'
           AND FechaInicio < @finDia
           AND FechaFin > @inicioDia
         ORDER BY FechaInicio`,
      );

    return resultado.recordset.map((fila) => ({
      inicio: formatearLocal(fila.FechaInicio),
      fin: formatearLocal(fila.FechaFin),
    }));
  }

  private traducirDuplicado(error: unknown, nombre: string): never {
    const numero = (error as { number?: number }).number;
    if (numero !== undefined && ERROR_CLAVE_DUPLICADA.includes(numero)) {
      throw new ErrorDeNegocio(409, `Ya existe una sala con el nombre "${nombre}"`);
    }
    throw error;
  }
}
