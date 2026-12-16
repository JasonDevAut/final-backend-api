/** Usuario local asociado a una identidad de Entra ID. */
export interface Usuario {
  id: number;
  entraObjectId: string;
  correo: string;
  nombre: string;
  rol: string;
}

export interface NuevoUsuario {
  entraObjectId: string;
  correo: string;
  nombre: string;
  rol: string;
}

/** Puerto de persistencia de usuarios. */
export interface IUsuariosRepository {
  buscarPorEntraObjectId(entraObjectId: string): Promise<Usuario | null>;
  crear(datos: NuevoUsuario): Promise<Usuario>;
  actualizarPerfil(id: number, correo: string, nombre: string): Promise<void>;
  listar(): Promise<Usuario[]>;
}

export const USUARIOS_REPOSITORY = 'USUARIOS_REPOSITORY';
