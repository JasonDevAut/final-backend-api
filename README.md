# coworking-api

API REST para gestionar salas de reuniones, usuarios y reservas de un coworking.
Repositorio 1 del examen final (aplicación NestJS).

## Stack

- TypeScript y NestJS 11 (Modules, Controllers, Providers, Middleware, Guards, Filters).
- Autenticación con access tokens de **Microsoft Entra ID** (JWT RS256 validado contra JWKS).
- **SQL Server** para datos persistentes (procedimiento `usp_RegistrarReserva`).
- **Redis** para caché de disponibilidad de salas.
- Pruebas con Jest (unitarias y end-to-end).

## Requisitos

- Node.js 20 o superior (probado con Node 24).
- Docker, para SQL Server y Redis locales.
- Repositorio `coworking-bbdd` levantado con su `docker compose up -d` (ver su README).
- Un tenant de Entra ID con la aplicación registrada (ver sección "Entra ID").

## Instalación

Orden de arranque. Primero la base de datos, después la API:

```bash
# 1. En coworking-bbdd: SQL Server con la base cargada
cd ../coworking-bbdd
docker compose up -d

# 2. En coworking-api: Redis, dependencias y configuración
cd ../coworking-api
docker compose up -d     # solo Redis
npm install
cp .env.example .env     # completar los valores; SQL_SERVER_PASSWORD debe ser la de coworking-bbdd
```

SQL Server no está en este compose: lo levanta el proyecto `coworking-bbdd`, que también carga los scripts. Ver `coworking-bbdd/docs/levantar-en-otra-pc.md`.

## Variables de entorno

| Variable | Obligatoria | Descripción |
|---|---|---|
| `PORT` | Sí | Puerto del servidor HTTP. |
| `SQL_SERVER_HOST` | Sí | Host de SQL Server. |
| `SQL_SERVER_PORT` | No (1433) | Puerto de SQL Server. |
| `SQL_SERVER_DATABASE` | Sí | Base de datos (`CoworkingReservas`). |
| `SQL_SERVER_USER` | Sí | Usuario de SQL Server. |
| `SQL_SERVER_PASSWORD` | Sí | Contraseña de SQL Server. |
| `SQL_SERVER_TRUST_SERVER_CERTIFICATE` | No (`true`) | Confiar en el certificado (solo desarrollo). |
| `REDIS_URL` | Sí | Cadena de conexión de Redis, por ejemplo `redis://localhost:6379`. |
| `ENTRA_TENANT_ID` | Sí | ID del tenant de Entra ID. |
| `ENTRA_CLIENT_ID` | Sí | Client ID del registro de la API en Entra ID. |
| `ZONA_HORARIA` | No (`America/Lima`) | Zona de la franja operativa (07:00 a 22:00). |

Si falta una variable obligatoria, la aplicación no arranca y el error indica cuál es.
El archivo `.env` no se versiona.

## Scripts npm

| Script | Descripción |
|---|---|
| `npm run build` | Compila a `dist/`. |
| `npm start` | Ejecuta la versión compilada. |
| `npm run start:dev` | Modo desarrollo con recarga. |
| `npm run lint` | Revisa el código con oxlint. |
| `npm test` | Pruebas unitarias. |
| `npm run test:e2e` | Pruebas end-to-end. Requiere SQL Server y Redis levantados y la base cargada. |
| `npm run login` | Obtiene un token de Entra ID desde la terminal y lo guarda en `.env` según el rol de la cuenta. |
| `E2E_REDIS_CAIDA=1 npm run test:e2e -- redis-caida` | Detiene el contenedor `coworking-redis` y verifica que la API sigue funcionando. Lo vuelve a levantar al final. |

## Entra ID

Pasos para configurar el tenant. Se hacen una sola vez en el portal de Azure (Microsoft Entra admin center).

1. **Registrar la API:** *App registrations* → *New registration*. Nombre `coworking-api`, cuentas de este directorio únicamente. Copiar el *Application (client) ID* a `ENTRA_CLIENT_ID` y el *Directory (tenant) ID* a `ENTRA_TENANT_ID`.
2. **Definir roles de aplicación:** en el registro, *App roles* → *Create app role* dos veces:
   - Display name `Admin`, value `Admin`, allowed member types *Users/Groups*.
   - Display name `Usuario`, value `Usuario`, allowed member types *Users/Groups*.
3. **Forzar tokens v2:** en el registro, *Manifiesto*, cambia `"requestedAccessTokenVersion"` de `null` a `2` y guarda. Sin este paso Entra ID emite tokens v1 (`iss` = `sts.windows.net`) y la API los rechaza con 401.
4. **Asignar usuarios a roles:** *Enterprise applications* → `coworking-api` → *Users and groups* → *Add user/group* y elegir un rol para cada usuario de prueba.
5. **Permitir el inicio de sesión desde la terminal:** en el registro `coworking-api`, ve a *Autenticación → Agregar plataforma → Aplicaciones móviles y de escritorio* y agrega la URI `http://localhost:8400/callback`. En *Configuración avanzada*, activa **Permitir flujos de cliente público**.
6. **Obtener tokens:** ejecuta ``npm run login` por cada cuenta que quieras probar. Cada comando abre el inicio de sesión en el navegador y guarda el token en `.env`, según el rol que traiga la cuenta: `TOKEN_ADMIN`, `TOKEN_USUARIO` o `TOKEN_SIN_ROL`. `request.http` los lee automáticamente con `{{$dotenv ...}}`.

La API valida en cada petición: firma RS256 contra las claves del tenant, emisor (`https://login.microsoftonline.com/{tenant}/v2.0`), audiencia y vigencia. Los roles se leen del claim `roles`. Un usuario sin roles de aplicación recibe 403.

## Endpoints

Todas las rutas van bajo `/api`, salvo `/health`. Las rutas requieren `Authorization: Bearer <token>`, excepto `/health`.

| Método | Ruta | Rol | Descripción |
|---|---|---|---|
| GET | `/health` | Público | Estado del servicio. |
| GET | `/api/usuarios/me` | Usuario, Admin | Perfil del usuario; lo crea en el primer acceso. |
| GET | `/api/usuarios` | Admin | Lista de usuarios. |
| GET | `/api/salas` | Usuario, Admin | Salas activas. Admin puede añadir `?incluirInactivas=true`. |
| GET | `/api/salas/:id` | Usuario, Admin | Detalle de una sala. |
| POST | `/api/salas` | Admin | Crear sala. |
| PATCH | `/api/salas/:id` | Admin | Editar nombre, capacidad o ubicación. |
| DELETE | `/api/salas/:id` | Admin | Desactivar sala (204). |
| GET | `/api/salas/:id/disponibilidad?fecha=YYYY-MM-DD` | Usuario, Admin | Intervalos ocupados del día. Usa caché Redis. |
| POST | `/api/reservas` | Usuario, Admin | Crear reserva. |
| GET | `/api/reservas/mias` | Usuario, Admin | Reservas del usuario autenticado. |
| GET | `/api/reservas` | Admin | Todas las reservas; filtros `salaId`, `desde`, `hasta`. |
| GET | `/api/reservas/:id` | Dueño o Admin | Detalle de una reserva. |
| PATCH | `/api/reservas/:id/cancelar` | Dueño o Admin | Cancelar. El Usuario debe hacerlo al menos 1 hora antes. |

### Formato de error

Todas las respuestas de error tienen la forma:

```json
{ "statusCode": 409, "message": "horario ocupado: ...", "timestamp": "2026-12-12T13:00:00.000Z" }
```

### Reglas de reserva

- Duración entre 30 minutos y 4 horas, dentro de un mismo día.
- Franja de operación de 07:00 a 22:00 en `ZONA_HORARIA`.
- No puede empezar en el pasado.
- No puede solaparse con una reserva activa de la misma sala.
- Las salas inactivas no admiten reservas.

Las fechas de entrada son ISO 8601 con zona horaria (por ejemplo `2027-01-18T10:00:00-05:00`). Se guardan y devuelven en hora local del coworking, sin zona.

## Caché en Redis

| Clave | Contenido | TTL | Invalidación |
|---|---|---|---|
| `disponibilidad:{salaId}:{fecha}` | Intervalos ocupados del día | 300 s | Al registrar o cancelar una reserva de esa sala y día. |

Si Redis no responde, la API sigue funcionando con SQL Server y registra una advertencia.

## Pruebas

- **Unitarias** (`npm test`): reglas de horario, ventana de cancelación, servicios de salas y reservas con repositorios falsos, y conversión de zona horaria.
- **End-to-end** (`npm run test:e2e`): API completa contra SQL Server y Redis reales. Como no se pueden obtener tokens de Entra ID en el entorno de pruebas, estas pruebas reemplazan la verificación RS256 por una firma HS256 de prueba. El resto del flujo es el real.
- **Manuales** con `request.http` y la extensión REST Client, usando tokens reales de Entra ID.

## Estructura

```
src/
  auth/            Estrategia JWT de Entra ID, guards globales, decoradores de rol
  cache/           Caché de disponibilidad en Redis (tolerante a fallos)
  common/          Filtro de errores, middleware de logging, utilidades de zona horaria
  config/          Validación de variables de entorno
  database/        Factory del pool de SQL Server
  health/          Endpoint /health
  redis/           Factory del cliente de Redis
  reservas/        Módulo de reservas (repositorio, servicio, reglas, controller)
  salas/           Módulo de salas y disponibilidad
  usuarios/        Módulo de usuarios y aprovisionamiento
test/              Pruebas end-to-end
```

## Decisiones de diseño

- **Repository pattern:** cada módulo declara una interfaz de repositorio con token de inyección; la implementación SQL se registra con `useClass`. Los servicios no conocen `mssql`.
- **Factory providers:** `SQL_POOL` y `REDIS_CLIENT` se crean con `useFactory`.
- **Concurrencia:** el procedimiento `usp_RegistrarReserva` bloquea la sala con `UPDLOCK`/`HOLDLOCK`, así que dos solicitudes simultáneas para el mismo horario no pueden ambas tener éxito.
- **Redis sin estado de sesión:** la autenticación es JWT stateless. Redis solo guarda la caché de disponibilidad.
- **Código 422 del procedimiento:** la API lo responde como 409 con motivo "sala inactiva", según la especificación de salas.

## Documentación adicional

- [Agregar un usuario de prueba](docs/agregar-usuario-de-prueba.md): crear un usuario en Entra ID, asignarle un rol y obtener su token.
