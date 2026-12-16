import { Inject, Injectable } from '@nestjs/common';
import * as sql from 'mssql';
import { SQL_POOL } from '../../../infrastructure/database/database.constants';
import { IUsuariosRepository, NuevoUsuario, Usuario } from '../domain/usuario';

interface FilaUsuario {
  Id: number;
  EntraObjectId: string;
  Correo: string;
  Nombre: string;
  Rol: string;
}

function mapearFila(fila: FilaUsuario): Usuario {
  return {
    id: fila.Id,
    entraObjectId: fila.EntraObjectId,
    correo: fila.Correo,
    nombre: fila.Nombre,
    rol: fila.Rol,
  };
}

@Injectable()
export class SqlUsuariosRepository implements IUsuariosRepository {
  constructor(@Inject(SQL_POOL) private readonly pool: sql.ConnectionPool) {}

  async buscarPorEntraObjectId(entraObjectId: string): Promise<Usuario | null> {
    const resultado = await this.pool
      .request()
      .input('entraObjectId', sql.NVarChar(36), entraObjectId)
      .query<FilaUsuario>(
        `SELECT Id, EntraObjectId, Correo, Nombre, Rol
         FROM dbo.Usuarios
         WHERE EntraObjectId = @entraObjectId`,
      );

    const fila = resultado.recordset[0];
    return fila ? mapearFila(fila) : null;
  }

  async crear(datos: NuevoUsuario): Promise<Usuario> {
    const resultado = await this.pool
      .request()
      .input('entraObjectId', sql.NVarChar(36), datos.entraObjectId)
      .input('correo', sql.NVarChar(255), datos.correo)
      .input('nombre', sql.NVarChar(150), datos.nombre)
      .input('rol', sql.NVarChar(20), datos.rol)
      .query<FilaUsuario>(
        `INSERT INTO dbo.Usuarios (EntraObjectId, Correo, Nombre, Rol)
         OUTPUT INSERTED.Id, INSERTED.EntraObjectId, INSERTED.Correo, INSERTED.Nombre, INSERTED.Rol
         VALUES (@entraObjectId, @correo, @nombre, @rol)`,
      );

    return mapearFila(resultado.recordset[0]);
  }

  async actualizarPerfil(id: number, correo: string, nombre: string): Promise<void> {
    await this.pool
      .request()
      .input('id', sql.Int, id)
      .input('correo', sql.NVarChar(255), correo)
      .input('nombre', sql.NVarChar(150), nombre)
      .query(
        `UPDATE dbo.Usuarios
         SET Correo = @correo, Nombre = @nombre
         WHERE Id = @id`,
      );
  }

  async listar(): Promise<Usuario[]> {
    const resultado = await this.pool
      .request()
      .query<FilaUsuario>(
        `SELECT Id, EntraObjectId, Correo, Nombre, Rol
         FROM dbo.Usuarios
         ORDER BY Nombre`,
      );

    return resultado.recordset.map(mapearFila);
  }
}
