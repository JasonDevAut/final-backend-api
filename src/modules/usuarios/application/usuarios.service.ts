import { Inject, Injectable } from '@nestjs/common';
import { ROLE_ADMIN, ROLE_USUARIO, UsuarioAutenticado } from '../../auth/domain/auth.types';
import { IUsuariosRepository, USUARIOS_REPOSITORY, Usuario } from '../domain/usuario';

/** Código de SQL Server para violación de índice único. */
const ERROR_CLAVE_DUPLICADA = [2601, 2627];

@Injectable()
export class UsuariosService {
  constructor(
    @Inject(USUARIOS_REPOSITORY)
    private readonly repositorio: IUsuariosRepository,
  ) {}

  /**
   * Devuelve el usuario local asociado a la identidad de Entra ID.
   * En el primer acceso lo crea; en accesos posteriores actualiza correo y nombre si cambiaron.
   */
  async obtenerOCrear(identidad: UsuarioAutenticado): Promise<Usuario> {
    const correo = identidad.correo ?? `${identidad.oid}@sin-correo.local`;
    const nombre = identidad.nombre ?? correo;

    const existente = await this.repositorio.buscarPorEntraObjectId(identidad.oid);

    if (!existente) {
      return this.crearSinDuplicar(identidad, correo, nombre);
    }

    if (existente.correo !== correo || existente.nombre !== nombre) {
      await this.repositorio.actualizarPerfil(existente.id, correo, nombre);
      return { ...existente, correo, nombre };
    }

    return existente;
  }

  listar(): Promise<Usuario[]> {
    return this.repositorio.listar();
  }

  /**
   * Crea el usuario local. Si dos peticiones del mismo usuario llegan a la vez,
   * la segunda choca con el índice único y se recupera el registro creado por la primera.
   */
  private async crearSinDuplicar(
    identidad: UsuarioAutenticado,
    correo: string,
    nombre: string,
  ): Promise<Usuario> {
    const rol = identidad.roles.includes(ROLE_ADMIN) ? ROLE_ADMIN : ROLE_USUARIO;

    try {
      return await this.repositorio.crear({
        entraObjectId: identidad.oid,
        correo,
        nombre,
        rol,
      });
    } catch (error: unknown) {
      const numero = (error as { number?: number }).number;
      if (numero !== undefined && ERROR_CLAVE_DUPLICADA.includes(numero)) {
        const creado = await this.repositorio.buscarPorEntraObjectId(identidad.oid);
        if (creado) {
          return creado;
        }
      }
      throw error;
    }
  }
}
