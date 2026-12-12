/** Roles de aplicación definidos en el registro de la API en Entra ID. */
export const ROLE_ADMIN = 'Admin';
export const ROLE_USUARIO = 'Usuario';

/** Identidad del usuario autenticado, extraída de los claims del token. */
export interface UsuarioAutenticado {
  /** Identificador de objeto del usuario en Entra ID (claim 'oid'). */
  oid: string;
  correo: string | null;
  nombre: string | null;
  roles: string[];
}
