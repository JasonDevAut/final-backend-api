#!/usr/bin/env node
/**
 * Obtiene un access token de Microsoft Entra ID para probar la API desde request.http.
 *
 * Usa el flujo Authorization Code con PKCE, sin secreto de cliente. El rol lo decide Entra ID:
 * según el claim `roles` del token, el script guarda el token en TOKEN_ADMIN, TOKEN_USUARIO
 * o TOKEN_SIN_ROL dentro de .env. El token nunca se muestra completo en consola.
 *
 * Uso:  npm run login
 *
 * Requisito en Entra ID: el registro coworking-api debe tener la plataforma
 * "Aplicaciones móviles y de escritorio" con la URI http://localhost:8400/callback
 * y "Permitir flujos de cliente público" activado.
 */
import { createHash, randomBytes } from 'node:crypto';
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';

const PUERTO = 8400;
const REDIRECT_URI = `http://localhost:${PUERTO}/callback`;
const TIEMPO_MAXIMO_MS = 3 * 60_000;

/** Variable de .env donde se guarda el token según el rol que trae. Admin tiene prioridad. */
const VARIABLE_POR_ROL = [
  { rolEntra: 'Admin', variable: 'TOKEN_ADMIN' },
  { rolEntra: 'Usuario', variable: 'TOKEN_USUARIO' },
];
const VARIABLE_SIN_ROL = 'TOKEN_SIN_ROL';

const rutaEnv = resolve(import.meta.dirname, '..', '.env');
const variables = leerEnv(rutaEnv);
const tenant = variables.ENTRA_TENANT_ID;
const clientId = variables.ENTRA_CLIENT_ID;

if (!tenant || !clientId || clientId.startsWith('pendiente')) {
  console.error('Faltan ENTRA_TENANT_ID o ENTRA_CLIENT_ID válidos en .env');
  process.exit(1);
}

const base = `https://login.microsoftonline.com/${tenant}/oauth2/v2.0`;
// La API es también el cliente que pide el token: Entra ID exige el identificador GUID como recurso (AADSTS90009).
const scope = `${clientId}/.default openid`;

const verificador = randomBytes(32).toString('base64url');
const desafio = createHash('sha256').update(verificador).digest('base64url');
const estado = randomBytes(16).toString('base64url');

const urlLogin = `${base}/authorize?${new URLSearchParams({
  client_id: clientId,
  response_type: 'code',
  redirect_uri: REDIRECT_URI,
  response_mode: 'query',
  scope,
  state: estado,
  code_challenge: desafio,
  code_challenge_method: 'S256',
  prompt: 'login',
})}`;

console.log('Inicia sesión en el navegador con la cuenta que quieres probar.');
console.log(`Si no se abre sola, copia esta URL:\n${urlLogin}\n`);
execFile('xdg-open', [urlLogin], () => {});

const codigo = await esperarCodigo();

const respuesta = await fetch(`${base}/token`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    client_id: clientId,
    grant_type: 'authorization_code',
    code: codigo,
    redirect_uri: REDIRECT_URI,
    code_verifier: verificador,
    scope,
  }),
});
const datos = await respuesta.json();
if (!respuesta.ok) {
  console.error(`Entra ID rechazó el intercambio: ${datos.error}. ${datos.error_description ?? ''}`);
  process.exit(1);
}

const claims = JSON.parse(Buffer.from(datos.access_token.split('.')[1], 'base64url').toString());
const roles = claims.roles ?? [];
console.log(`aud: ${claims.aud}`);
console.log(`roles: ${JSON.stringify(roles)}`);

const destino = VARIABLE_POR_ROL.find(({ rolEntra }) => roles.includes(rolEntra));
const variable = destino?.variable ?? VARIABLE_SIN_ROL;
if (!destino) {
  console.warn('Aviso: la cuenta no tiene rol Admin ni Usuario en coworking-api. Se guarda como TOKEN_SIN_ROL.');
}

escribirVariable(rutaEnv, variable, datos.access_token);
console.log(`Token guardado en .env como ${variable} (vence en ${Math.round(datos.expires_in / 60)} min).`);

/** Espera en localhost al redireccionamiento de Entra ID y devuelve el código de autorización. */
function esperarCodigo() {
  return new Promise((resolver, rechazar) => {
    const servidor = createServer((peticion, respuesta) => {
      const url = new URL(peticion.url, REDIRECT_URI);
      if (url.pathname !== '/callback') {
        respuesta.writeHead(404).end();
        return;
      }

      const error = url.searchParams.get('error_description') ?? url.searchParams.get('error');
      const codigoRecibido = url.searchParams.get('code');
      const estadoRecibido = url.searchParams.get('state');

      respuesta.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      servidor.close();

      if (error || !codigoRecibido || estadoRecibido !== estado) {
        respuesta.end('<p>No se pudo completar el inicio de sesión. Revisa la terminal.</p>');
        rechazar(new Error(error ?? 'La respuesta de Entra ID no es válida (state no coincide)'));
        return;
      }

      respuesta.end('<p>Inicio de sesión completado. Puedes cerrar esta ventana.</p>');
      resolver(codigoRecibido);
    });

    servidor.listen(PUERTO, '127.0.0.1');

    setTimeout(() => {
      servidor.close();
      rechazar(new Error('Tiempo agotado esperando el inicio de sesión'));
    }, TIEMPO_MAXIMO_MS).unref();
  });
}

function leerEnv(ruta) {
  if (!existsSync(ruta)) return {};
  return Object.fromEntries(
    readFileSync(ruta, 'utf8')
      .split('\n')
      .filter((linea) => linea.includes('=') && !linea.trim().startsWith('#'))
      .map((linea) => {
        const indice = linea.indexOf('=');
        return [linea.slice(0, indice).trim(), linea.slice(indice + 1).trim()];
      }),
  );
}

function escribirVariable(ruta, nombre, valor) {
  const lineas = existsSync(ruta)
    ? readFileSync(ruta, 'utf8').split('\n').filter((linea) => !linea.startsWith(`${nombre}=`))
    : [];
  while (lineas.length > 0 && lineas[lineas.length - 1] === '') lineas.pop();
  lineas.push(`${nombre}=${valor}`);
  writeFileSync(ruta, `${lineas.join('\n')}\n`, { mode: 0o600 });
}
