import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { passportJwtSecret } from 'jwks-rsa';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { UsuarioAutenticado } from '../domain/auth.types';

/** Claims relevantes de un access token v2 de Microsoft Entra ID. */
interface ClaimsEntra {
  oid?: string;
  preferred_username?: string;
  email?: string;
  name?: string;
  roles?: string[];
}

/**
 * Valida el access token de Entra ID: firma RS256 contra las claves JWKS del tenant,
 * emisor, audiencia y vigencia.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(config: ConfigService) {
    const tenantId = config.getOrThrow<string>('ENTRA_TENANT_ID');
    const clientId = config.getOrThrow<string>('ENTRA_CLIENT_ID');

    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      algorithms: ['RS256'],
      issuer: `https://login.microsoftonline.com/${tenantId}/v2.0`,
      audience: [clientId, `api://${clientId}`],
      secretOrKeyProvider: passportJwtSecret({
        cache: true,
        rateLimit: true,
        jwksRequestsPerMinute: 10,
        jwksUri: `https://login.microsoftonline.com/${tenantId}/discovery/v2.0/keys`,
      }),
    });
  }

  validate(payload: ClaimsEntra): UsuarioAutenticado {
    if (!payload.oid) {
      throw new UnauthorizedException('El token no contiene el identificador de usuario (oid)');
    }

    return {
      oid: payload.oid,
      correo: payload.preferred_username ?? payload.email ?? null,
      nombre: payload.name ?? null,
      roles: payload.roles ?? [],
    };
  }
}
