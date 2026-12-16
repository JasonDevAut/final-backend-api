# Agregar un usuario de prueba

Pasos para crear un usuario nuevo en Entra ID, asignarle un rol de la API y obtener su token con `npm run login`.

## Requisitos

- Tener acceso de administrador al tenant (`ENTRA_TENANT_ID` en `.env`).
- Haber configurado el registro `coworking-api` con la URI `http://localhost:8400/callback` y **Permitir flujos de cliente público** activado.
- Haber creado los roles de aplicación `Admin` y `Usuario` en `coworking-api`.

## Paso 1: crear el usuario

1. Entra a **https://entra.microsoft.com** y ve a **Identidad → Usuarios → Usuarios** (en inglés, *Users*).
2. Haz clic en **Nuevo usuario → Crear nuevo usuario**.
3. Completa:
   - **Nombre de usuario:** por ejemplo `prueba.usuario`.
   - **Nombre para mostrar:** por ejemplo `Usuario de prueba`.
   - **Contraseña:** usa la generación automática o escribe una temporal.
4. Anota el **Nombre de usuario principal (UPN)** que aparece. Tiene la forma `prueba.usuario@<dominio>.onmicrosoft.com` (o el dominio de tu tenant).
5. Haz clic en **Revisar y crear**, luego en **Crear**.

## Paso 2: asignarle un rol de la API

1. Ve a **Aplicaciones empresariales** y abre `coworking-api`.
2. Entra a **Usuarios y grupos → Agregar usuario/grupo**.
3. En **Usuarios**, haz clic en **Ninguno seleccionado**, busca el usuario nuevo y pulsa **Seleccionar**.
4. En **Seleccionar un rol**, elige:
   - `Usuario` para un usuario normal.
   - `Admin` para un administrador.
5. Pulsa **Asignar**.

No asignes grupos: el tenant no tiene licencia P1 y Entra ID no los permite para esta aplicación.

## Paso 3: obtener el token del usuario

En la terminal, dentro de `backend/coworking-api`:

```bash
npm run login
```

1. Se abre el navegador con la pantalla de inicio de sesión de Microsoft.
2. Si el navegador ya tiene otra cuenta abierta, elige **Usar otra cuenta** e inicia sesión con el usuario nuevo.
3. La primera vez, Entra ID puede pedirte **cambiar la contraseña temporal**. Hazlo y continúa.
4. La terminal muestra `aud`, `roles` y la confirmación de que el token se guardó en `.env`.

Revisa que `roles` contenga el rol que asignaste; el script guarda el token en la variable que corresponde. Si no aparece, vuelve al paso 2 y repite el inicio de sesión.

## Paso 4: probar en `request.http`

- Con `TOKEN_USUARIO` (rol `Usuario`): `GET /api/usuarios/me` debe responder 200. Los endpoints de administración deben responder 403.
- Con `TOKEN_ADMIN` (rol `Admin`): `GET /api/usuarios` debe responder 200 y listar también al usuario nuevo.

La primera llamada de un usuario nuevo crea su registro en la tabla `Usuarios` de SQL Server.

## Probar un usuario sin rol

Para comprobar que la API rechaza a quien no tiene rol de aplicación, crea otro usuario (paso 1) pero **no** le asignes rol (omite el paso 2) y ejecuta `npm run login`. El token se guarda como `TOKEN_SIN_ROL`; cualquier ruta protegida responde **403**.

## Problemas comunes

| Síntoma | Causa | Solución |
|---|---|---|
| El token se guarda como `TOKEN_SIN_ROL` | El usuario no tiene el rol asignado o no inició sesión después de asignarlo. | Revisa el paso 2 y repite `npm run login`. |
| `AADSTS50105` o el usuario no puede iniciar sesión | El usuario no está asignado a la aplicación. | Revisa el paso 2. |
| `AADSTS50076` o pide MFA | Entra ID exige un segundo factor. | Completa el registro de MFA o usa una cuenta sin MFA. |
| 403 en `request.http` aunque el token trae `roles` | El token se generó antes de la asignación. | Vuelve a ejecutar `npm run login`. |
| El token anterior dejó de funcionar | `npm run login` sobrescribe `TOKEN_ADMIN` o `TOKEN_USUARIO` en `.env`. | Usa el token nuevo: REST Client lo lee de `.env` automáticamente. |

## Notas

- `npm run login` guarda el token en `TOKEN_ADMIN`, `TOKEN_USUARIO` o `TOKEN_SIN_ROL` según el claim `roles`. Si entras con otra cuenta del mismo rol, el token anterior se reemplaza.
- Los tokens duran cerca de una hora. Vuelve a ejecutar el comando cuando expiren.
- Para quitar a un usuario de prueba, borra su asignación en **Aplicaciones empresariales → coworking-api → Usuarios y grupos**, o elimina el usuario en **Usuarios**.
