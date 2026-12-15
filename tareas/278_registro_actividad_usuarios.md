# Tarea 278: Registro de toda la actividad de los usuarios

> **Plan:** [278 — Registro de la actividad de los usuarios](../planes/278_plan_registro_actividad_usuarios.md)

## Propósito

Guardar para siempre todo lo que hacen los usuarios: cada petición HTTP, con su entrada y su salida, y los eventos de negocio relevantes (accesos, administración, tokens, OAuth, ajustes y solicitudes). El registro tenía que cubrir también las rutas que se añadan en el futuro sin tocar nada. Tampoco podía guardar secretos ni duplicar textos largos que ya están en la base de datos. Los administradores lo consultan desde la nueva sección «Actividad» del panel.

## Arquitectura y flujo

- **Peticiones (`RequestLog`, colección `requestlogs`).** El middleware global `requestLog` se monta en `server.ts` justo después de CORS y antes de `express.json` y de cualquier ruta.
  - Asigna un `requestId` (UUID) y lo devuelve en la cabecera `X-Request-Id`.
  - Captura la respuesta envolviendo `res.write` y `res.end`.
  - Al terminar o cortarse la conexión, guarda una sola entrada saneada, sin hacer esperar al cliente.
- **Saneador (`log-sanitizer.ts`).** Aplica reglas genéricas, válidas para cualquier ruta:
  - oculta campos sensibles por nombre, valores secretos (JWT, `plp_…`, `Bearer`) y parámetros secretos de URL;
  - sustituye los textos de más de 500 caracteres por `{omitido, longitud, sha256}` y las listas largas por `{total, ids}`;
  - guarda solo los metadatos de los archivos;
  - aplica topes de profundidad y de 16 KB por lado.
- **Contexto de la petición (`AsyncLocalStorage`).** `request-context.ts` conserva el contexto durante toda la petición. `keepRequestContext()` lo mantiene a través de `express.json` y multer, que lo perdían.
- **Eventos (`ActivityLog`).**
  - `logActivity()` registra los eventos nuevos y nunca lanza.
  - Un hook `pre('save')` copia el `requestId` en cualquier evento que se guarde durante la petición, salvo que el evento sea de otro usuario.
  - Las llamadas internas de las herramientas MCP envían `x-parent-request-id`, que enlaza cada llamada con la petición MCP de origen.
- **Supresión.** Al eliminar un usuario, `anonymizeUserLogs()` borra de sus registros los datos personales y la entrada y salida, y los marca como `anonymized`.
- **Consulta (solo admin).** `GET /api/admin/audit/{requests, requests/:id, events, actions, stats}`, con paginación de 50 y filtros. Por defecto se excluyen las lecturas (`GET`/`HEAD`).
- **Frontend.** `AdminAuditFacade` (signals) alimenta la sección `app-admin-activity`, formada por:
  - el contenedor, con los modos «Acciones» y «Todas las peticiones», las estadísticas y la paginación;
  - `app-admin-activity-filters`, con los filtros;
  - `app-admin-activity-list`, con la lista;
  - `app-admin-activity-detail`, con el JSON de entrada y salida.

  Textos en ES/CA, incluidos los nombres legibles de las acciones.

Documentación técnica completa: `documentation/registro_actividad.md`.

## Archivos modificados

**Backend: archivos nuevos**

1. `backend/src/models/RequestLog.ts`: modelo de las peticiones, con índices por fecha, usuario, ruta, proyecto y `requestId`, sin TTL.
2. `backend/src/middlewares/request-log.middleware.ts`: registro de todas las peticiones (origen `web`/`mcp`/`mcp-interno`/`oauth`, `projectId`, metadatos de archivos).
3. `backend/src/services/log-sanitizer.ts`: reglas de saneado.
4. `backend/src/services/request-context.ts`: `AsyncLocalStorage`, `currentRequest()`, `keepRequestContext()` y `actorOf()`.
5. `backend/src/services/response-capture.ts`: captura de la respuesta, hasta 2 MB para JSON.
6. `backend/src/services/activity-log.service.ts`: `logActivity()` y `anonymizeUserLogs()`.
7. `backend/src/controllers/audit.controller.ts`: endpoints de consulta.

**Backend: archivos modificados**

8. `backend/src/server.ts`: monta `requestLog`, envuelve `express.json` con `keepRequestContext` y expone `X-Request-Id` por CORS.
9. `backend/src/middlewares/upload.middleware.ts`: envuelve los métodos de multer con `keepRequestContext`.
10. `backend/src/models/ActivityLog.ts`: `userId` pasa a ser opcional, se añade `requestId` con el hook `pre('save')` y nuevos índices.
11. `backend/src/routes/admin.routes.ts`: rutas `/audit/*`.
12. `backend/src/mcp/internal-api.client.ts`: cabeceras `x-plappin-source` y `x-parent-request-id`.
13. Controladores `auth`, `access`, `admin`, `admin-invite`, `api-token`, `settings`, `solicitudes` y `mcp/oauth/oauth-consent`: eventos nuevos y `res.locals.actor` en los accesos sin sesión.

**Backend: tests**

14. `backend/src/tests/`:
    - nuevos: `log-sanitizer`, `request-log`, `request-log-coverage`, `activity-events` y `admin-audit`;
    - modificado: `testUtils.ts`, que añade `waitForRequestLog`.

**Frontend**

15. `frontend/src/app/features/admin/models/audit.model.ts` y `services/admin-audit.facade.ts` (+ spec).
16. `frontend/src/app/features/admin/components/admin-activity{,-filters,-list,-detail}/`: componentes con plantilla, SCSS BEM y spec.
17. `frontend/src/app/features/admin/components/admin-dashboard/`: añade la sección al panel y a su spec.
18. `frontend/src/app/features/admin/i18n/admin.{es,ca}.ts`: textos de la sección y nombres de las acciones.

**Documentación**

19. `documentation/registro_actividad.md`: documentación técnica.
20. `planes/278_plan_registro_actividad_usuarios.{md,html}` y `planes/README.md`: estado del plan.

## Decisiones técnicas

- **Dos colecciones separadas.** Las peticiones no se mezclan con los eventos: así no ensucian el historial de cambios de los proyectos ni las analíticas, que leen `ActivityLog`.
- **Middleware global antes de todo.** Es la única forma de cubrir las rutas futuras, los 404, los 401/403 y los JSON inválidos. Un test comprueba el orden de la pila para que nadie monte una ruta delante.
- **Captura en `write`/`end`.** Funciona igual con `res.json`, descargas, SSE y el servidor MCP, sin tocar los controladores.
- **Referencias en lugar de texto.** Los textos de más de 500 caracteres se guardan como longitud y hash. El `_id` del objeto y el `:id` de la ruta permiten encontrar el original en la base de datos.
- **Hook `pre('save')` + `AsyncLocalStorage`.** Así se enlazan los eventos con su petición sin modificar todos los sitios que ya escriben en `ActivityLog`. La comprobación de usuario evita que una cola arrancada en la petición de otro usuario herede su `requestId`.
- **`keepRequestContext`.** Se comprobó con un script temporal que multer perdía el contexto (`json: OK | subida: perdido`) y que el envoltorio lo arregla.
- **Retención indefinida, sin TTL**, por decisión del usuario. Para limitar el tamaño se aplican topes por registro y la sección muestra el tamaño en disco.
- **Propuestas por defecto aprobadas:**
  - se guarda la IP;
  - se guarda el correo intentado en los inicios de sesión fallidos;
  - los registros de un usuario eliminado se anonimizan;
  - el umbral de texto largo es de 500 caracteres.

## Verificación

- `cd backend && npm run typecheck`: 0 errores.
- Tests de backend sin Mongo (`log-sanitizer`, `request-log-coverage`): pasan en local.
- Tests de backend con Mongo: este equipo no puede ejecutarlos (no tiene AVX ni `libcrypto.so.1.1`), así que se validan en el CI de GitHub Actions.
- Frontend:
  - `npx ngc -p tsconfig.app.json --noEmit` y `npx eslint src/app/features/admin`: sin errores.
  - Specs de `features/admin`: 18 archivos y 105 tests en verde.
  - `npm test` completo: en verde, con lint, cobertura por archivo cumplida (global 99,5 % de sentencias) y comprobación zoneless superada.

## Desviaciones respecto al plan

- **Endpoints.** La consulta se separó en varios endpoints (`requests`, `requests/:id`, `events`, `actions`, `stats`) en lugar de uno solo, para paginar y filtrar cada tipo por su cuenta y cargar la entrada y la salida solo en el detalle.
- **Enlace de los eventos.** Se hizo con el hook `pre('save')` en lugar de modificar cada sitio que escribe en `ActivityLog`.
- **Contexto en los parsers.** Hizo falta `keepRequestContext` en `express.json` y multer; el plan no lo preveía.
- **Posición del middleware.** `requestLog` va después de CORS y antes de `express.json`, para registrar también los JSON inválidos.
- **Estadísticas.** Las de tamaño se muestran en la propia sección «Actividad».
- **`ActivityLog.userId`.** Pasa a ser opcional, para los eventos sin sesión como `LOGIN_FAILED`.
- **Eventos añadidos que no estaban en el plan:** `OAUTH_APPROVE`, `OAUTH_DENY`, `OAUTH_REVOKE` y `ADMIN_RESEND_INVITATION`.
