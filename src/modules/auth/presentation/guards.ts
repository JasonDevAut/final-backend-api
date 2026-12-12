import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';
import { IS_PUBLIC_KEY, ROLES_KEY } from './decorators';
import { ROLE_ADMIN, ROLE_USUARIO, UsuarioAutenticado } from '../domain/auth.types';

/** Guard global: exige token válido, salvo en rutas @Public(). */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private readonly reflector: Reflector) {
    super();
  }

  canActivate(context: ExecutionContext) {
    const esPublica = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (esPublica) {
      return true;
    }

    return super.canActivate(context);
  }
}

/**
 * Guard global: exige al menos un rol de aplicación válido.
 * Si la ruta define @Roles(...), basta con tener uno de ellos.
 * Un usuario sin roles de aplicación recibe 403 en cualquier ruta protegida.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const esPublica = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (esPublica) {
      return true;
    }

    const requeridos = this.reflector.getAllAndOverride<string[] | undefined>(
      ROLES_KEY,
      [context.getHandler(), context.getClass()],
    ) ?? [ROLE_ADMIN, ROLE_USUARIO];

    const request = context.switchToHttp().getRequest<{ user?: UsuarioAutenticado }>();
    const rolesUsuario = request.user?.roles ?? [];

    if (requeridos.some((rol) => rolesUsuario.includes(rol))) {
      return true;
    }

    throw new ForbiddenException('No tiene permisos para realizar esta operación');
  }
}
