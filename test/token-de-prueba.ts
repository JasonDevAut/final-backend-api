import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { createHmac } from 'crypto';

/** Secreto solo para pruebas: reemplaza la verificación RS256 contra Entra ID. */
export const SECRETO_PRUEBA = 'secreto-solo-para-pruebas-e2e';
export const TENANT_PRUEBA = 'tenant-de-prueba';
export const CLIENT_PRUEBA = 'client-de-prueba';

/** Estrategia de prueba: misma validación de claims que la real, con clave HS256. */
export class TokenPruebaStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(_config: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      algorithms: ['HS256'],
      secretOrKey: SECRETO_PRUEBA,
      issuer: `https://login.microsoftonline.com/${TENANT_PRUEBA}/v2.0`,
      audience: [CLIENT_PRUEBA, `api://${CLIENT_PRUEBA}`],
    });
  }

  validate(payload: { oid?: string; roles?: string[]; name?: string; preferred_username?: string }) {
    if (!payload.oid) {
      throw new Error('sin oid');
    }
    return {
      oid: payload.oid,
      correo: payload.preferred_username ?? null,
      nombre: payload.name ?? null,
      roles: payload.roles ?? [],
    };
  }
}

function base64url(entrada: Buffer | string): string {
  return Buffer.from(entrada).toString('base64url');
}

/** Firma un token HS256 con los claims indicados. */
export function crearToken(claims: Record<string, unknown>): string {
  const encabezado = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const cuerpo = base64url(
    JSON.stringify({
      iss: `https://login.microsoftonline.com/${TENANT_PRUEBA}/v2.0`,
      aud: CLIENT_PRUEBA,
      exp: Math.floor(Date.now() / 1000) + 3600,
      ...claims,
    }),
  );
  const firma = createHmac('sha256', SECRETO_PRUEBA)
    .update(`${encabezado}.${cuerpo}`)
    .digest('base64url');
  return `${encabezado}.${cuerpo}.${firma}`;
}
