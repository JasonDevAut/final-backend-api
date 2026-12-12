import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import { UsuarioAutenticado } from '../domain/auth.types';

export const IS_PUBLIC_KEY = 'isPublic';
export const ROLES_KEY = 'roles';

/** Marca una ruta como pública: no exige token. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Restringe una ruta a los roles indicados. */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);

/** Inyecta el usuario autenticado en el parámetro del controller. */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): UsuarioAutenticado => {
    const request = ctx.switchToHttp().getRequest<{ user: UsuarioAutenticado }>();
    return request.user;
  },
);
