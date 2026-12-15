# Registro de la actividad de los usuarios

Plappin guarda **para siempre** todo lo que hacen los usuarios, en dos colecciones de MongoDB que se consultan desde el panel de administración (sección «Actividad»). Se implementó en la tarea 278 (`planes/278_plan_registro_actividad_usuarios.md`).

| Colección | Qué guarda | Quién escribe |
|---|---|---|
| `requestlogs` (`RequestLog`) | Cada petición HTTP, con su entrada y su salida saneadas | El middleware `request-log.middleware.ts`, de forma automática |
| `activitylogs` (`ActivityLog`) | Eventos de negocio con significado (`LOGIN`, `GENERATE_PROJECT`, `ADMIN_DELETE_USER`…) | Los controladores, con `logActivity()` o escribiendo el modelo |

Las dos se enlazan por `requestId`: cada petición recibe un UUID, que se devuelve en la cabecera `X-Request-Id` y se copia en los eventos que se producen durante ella.

Ninguna de las dos tiene índice TTL. Se mantienen separadas para no meter ruido en el historial de cambios del proyecto (`GET /api/projects/:id/changes`) ni en las analíticas, que cuentan acciones de `ActivityLog`.

## Registro de peticiones

### Cobertura de todas las rutas, también las futuras

`requestLog` se monta en `server.ts` justo después de CORS y **antes** de `express.json` y de cualquier ruta o router (OAuth, `/api/auth`, `/api/mcp`, rutas protegidas…). Por eso:

- cualquier ruta nueva queda registrada sin hacer nada;
- también quedan las rutas inexistentes (404), las respuestas de los middlewares (401, 403) y los cuerpos JSON inválidos (400).

`request-log-coverage.test.ts` recorre la pila de la app y falla si alguna ruta o router se monta delante del registro. Las únicas peticiones que no se registran son los *preflight* `OPTIONS` que CORS contesta antes.

### Qué se guarda

`requestId`, `parentRequestId` (llamadas internas de las herramientas MCP), `userId`, `userEmail` y `role` (instantánea), `source` (`web`, `mcp`, `mcp-interno`, `oauth`), `method`, `route` (patrón, p. ej. `/api/projects/:id`), `path` (sin query), `projectId` (si la ruta es `/api/projects/:id…`), `params`, `query`, `body`, `files`, `status`, `response`, `responseType`, `responseBytes`, `durationMs`, `aborted`, `ip`, `userAgent` y `createdAt`.

El usuario sale de `req.user` (sesión web), de `req.mcp.user` (token MCP) o de `res.locals.actor`. Este último lo fijan los controladores que identifican al usuario sin sesión previa: login, registro, recuperación de contraseña y aceptación de invitación.

### Captura de la salida

`services/response-capture.ts` envuelve `res.write` y `res.end`, por donde pasa cualquier respuesta (`res.json`, `res.send`, descargas, SSE, servidor MCP), sin alterar lo que recibe el cliente:

- **JSON:** se guarda en memoria hasta 2 MB y luego se sanea. Si es más grande, solo se anota su tamaño.
- **Otros tipos** (binarios, descargas, `text/event-stream`): solo se guardan el tipo y los bytes.
- **Conexión cerrada antes de terminar** (por ejemplo, un stream SSE): se registra al cerrarse, con `aborted: true`.

El guardado no hace esperar al cliente. Si falla, solo se escribe en consola.

### Saneador (`services/log-sanitizer.ts`)

Las reglas son genéricas: no dependen de conocer cada ruta, así que también valen para las rutas nuevas.

| Caso | Qué se guarda |
|---|---|
| Campo con nombre sensible: `password`, `token`, `secret`, `authorization`, `cookie`, `code`, `code_verifier`, `apiKey`, `credential`, `link`, `signature`, `jwt` (en cualquier nivel) | `"[OCULTO]"` |
| Valor secreto aunque el campo no lo indique: JWT (`eyJ…`), tokens personales (`plp_…`), `Bearer …` | `"[OCULTO]"` |
| Parámetro secreto dentro de una URL (`token`, `code`, `access_token`, `refresh_token`, `id_token`, `invitacion`, `restablecer`) | El valor del parámetro como `[OCULTO]` |
| Texto de más de `LOG_MAX_STRING` caracteres (500) | `{ omitido, longitud, sha256 }`; el objeto conserva su `_id` y la ruta su `:id`, como referencia al dato que ya está en la base de datos |
| Lista de más de `LOG_MAX_ARRAY` elementos (20) | `{ total, ids }` |
| Archivos subidos | `{ campo, nombre, tipo, bytes }` |
| Más de `LOG_MAX_DEPTH` niveles (6) | `{ recortado: true }` |
| Un lado (entrada o salida) de más de `LOG_MAX_BYTES` (16 KB) tras sanear | `{ recortado, bytes, claves }` |
| Claves que MongoDB no admite (`$…`, con puntos) | Se sustituyen por `＄` y `．` |

Los umbrales se pueden cambiar por variables de entorno con esos mismos nombres.

**Si una ruta nueva maneja otro secreto,** hay que añadir su nombre de campo a `SENSITIVE_KEY` (o su patrón de valor a `SECRET_VALUE`) y cubrirlo en `log-sanitizer.test.ts`.

## Eventos de negocio

`services/activity-log.service.ts` exporta `logActivity(req, action, { userId?, projectId?, details? })`. Esta función nunca lanza: un fallo del registro no rompe la acción del usuario. Los eventos que se añadieron con esta tarea son:

- **Acceso:** `LOGIN`, `LOGIN_FAILED` (con el correo intentado y el motivo), `REGISTER`, `PASSWORD_RESET_REQUESTED`, `PASSWORD_RESET` y `ACCEPT_INVITATION`.
- **Administración:** `ADMIN_UPDATE_USER`, `ADMIN_DELETE_USER`, `ADMIN_INVITE_USER` y `ADMIN_RESEND_INVITATION`.
- **Conexiones con asistentes de IA:** `CREATE_API_TOKEN`, `REVOKE_API_TOKEN`, `OAUTH_APPROVE`, `OAUTH_DENY` y `OAUTH_REVOKE`.
- **Centro y solicitudes:** `UPDATE_SETTINGS`, `CREATE_SOLICITUD` y `UPDATE_SOLICITUD`.

Los eventos que ya existían (generar, editar, exportar…) no se han tocado.

### Enlace con la petición: `AsyncLocalStorage`

El middleware ejecuta el resto de la petición dentro de un `AsyncLocalStorage` (`services/request-context.ts`). Un hook `pre('save')` de `ActivityLog` copia el `requestId` de la petición en curso a cualquier evento que se guarde, lo escriba quien lo escriba. Solo lo copia si el evento no tiene usuario, si la petición no lo tiene, o si los dos coinciden. Así, una cola arrancada dentro de la petición de otro usuario no hereda su `requestId`.

Los middlewares que leen el cuerpo desde los eventos del socket, como multer, pierden ese contexto. Por eso `express.json` y los métodos de `uploadMemory` y `uploadDisk` se envuelven con `keepRequestContext()`, que ata su `next` al contexto de la petición. **Si se añade otro parser de cuerpo, hay que envolverlo igual**; `request-log.test.ts` lo comprueba con JSON y con multer.

## Privacidad y derecho de supresión

- Nunca se guardan contraseñas, tokens ni claves, ni el texto de los proyectos.
- Solo los administradores pueden consultar el registro.
- Al eliminar una cuenta (`DELETE /api/admin/users/:id`), `anonymizeUserLogs()` hace lo siguiente:
  - en los registros de ese usuario, y en los que llevan su correo en el cuerpo (como los inicios de sesión fallidos), borra `userEmail`, `ip`, `userAgent`, `query`, `body`, `files` y `response`, y los marca como `anonymized`;
  - quita el correo de los `LOGIN_FAILED` que lo contengan;
  - conserva qué se hizo, cuándo y sobre qué ids.
- La retención es indefinida por decisión del proyecto, y conviene recogerla en la política de privacidad.

## Consulta (solo administradores)

| Endpoint | Qué devuelve |
|---|---|
| `GET /api/admin/audit/requests` | Peticiones paginadas (50 por página), sin entrada ni salida. Filtros: `userId`, `method`, `route` (busca en la ruta y en el path), `from`, `to` (`AAAA-MM-DD`, incluye el día entero), `requestId`, `page`. Por defecto excluye `GET` y `HEAD`; `includeReads=true` las incluye |
| `GET /api/admin/audit/requests/:id` | Una petición completa |
| `GET /api/admin/audit/events` | Eventos paginados con el usuario y el proyecto poblados. Filtros: `userId`, `action`, `projectId`, `requestId`, `from`, `to`, `page` |
| `GET /api/admin/audit/actions` | Acciones distintas que existen, para el filtro |
| `GET /api/admin/audit/stats` | Número de peticiones y de eventos, y espacio en disco de `requestlogs` |

En el frontend, la sección `app-admin-activity` del panel tiene:

- dos modos, «Acciones» y «Todas las peticiones»;
- filtros, paginación y estadísticas de tamaño;
- un detalle con la entrada y la salida de cada petición;
- el botón «Ver petición» en cada evento que tenga `requestId`.

Los nombres legibles de las acciones están en `adminActivityActions` de `features/admin/i18n/admin.{es,ca}.ts`; una acción sin nombre se muestra con su código.

## Tamaño

La colección crece sin límite, y las copias de seguridad del despliegue (se conservan 10) crecen con ella. Con los topes del saneador, cada registro ocupa como mucho unos 32 KB (16 KB de entrada y 16 KB de salida). El tamaño en disco se ve en la cabecera de la sección «Actividad». Si algún día pesa demasiado, la salida prevista es archivar meses antiguos comprimidos fuera de Mongo, sin borrar nada.
