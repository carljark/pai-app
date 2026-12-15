# Plan 278: Registro de toda la actividad de los usuarios

> **Fecha:** 15 de diciembre de 2026 (revisado el mismo día tras la revisión del usuario)
> **Estado:** Implementado (tarea 278)
> **Partes afectadas:** backend / frontend (panel de administración) / despliegue

---

## 1. Objetivo

Hoy solo queda constancia de una parte de lo que hacen los usuarios: `ActivityLog` guarda unas 16 acciones de negocio (generar, borrar, exportar, traducir, revisar…) que se escriben a mano en cada controlador, y `UserSession` guarda la duración de las sesiones y las páginas visitadas. Faltan el inicio de sesión (y sus fallos), las acciones del administrador, los tokens, la configuración, las lecturas… y el panel solo muestra los 100 últimos registros sin filtros.

Se quiere que **toda petición a la API, presente o futura, quede registrada para siempre en MongoDB con sus datos de entrada y de salida** (parámetros de ruta, query, cuerpo y respuesta), sin secretos y sin textos extensos que ya estén en la base de datos (se guarda una referencia en su lugar). Además se completan los eventos de negocio que faltan y el administrador puede consultarlo todo filtrando por usuario, acción, ruta y fechas.

**Cambios respecto a la primera versión del plan:** sin caducidad (se elimina el TTL de 365 días); se guardan entradas y salidas saneadas; se registran todas las peticiones, también los sondeos, y la exclusión pasa a ser un filtro de la vista; y hay una prueba que garantiza que cualquier ruta nueva queda cubierta.

## 2. Escenarios

- **Escenario: cada petición queda registrada con su entrada y su salida**
  - **Dado** un docente con sesión iniciada
  - **Cuando** hace `PATCH /api/projects/:id/title` con `{ title: "Huerto escolar" }`
  - **Entonces** se guarda en `requestlogs` su `userId`, `PATCH`, la ruta `/api/projects/:id/title`, `params.id`, el cuerpo `{ title: "Huerto escolar" }`, el código 200, la respuesta saneada, la duración, la IP y el navegador
- **Escenario: las rutas futuras quedan registradas sin tocar nada**
  - **Dado** una ruta nueva registrada en la app en el test
  - **Cuando** se llama
  - **Entonces** aparece en `requestlogs`; y otro test recorre todas las rutas de la app y comprueba que el middleware de registro va delante de todas ellas
- **Escenario: los secretos nunca se guardan**
  - **Dado** peticiones a `/api/auth/login`, `/api/auth/reset-password`, `/api/users/me/tokens` u OAuth
  - **Cuando** se registran
  - **Entonces** `password`, `token`, `secret`, `authorization`, `code`, `apiKey` y similares (en cualquier nivel del cuerpo, de la query o de la respuesta) aparecen como `"[OCULTO]"`
- **Escenario: los textos extensos se sustituyen por una referencia**
  - **Dado** un `PUT /api/projects/:id` con `rawText` de 40 000 caracteres
  - **Cuando** se registra
  - **Entonces** en lugar del texto se guarda `{ omitido: true, longitud: 40000, sha256: "…" }`, y el proyecto queda localizado por `params.id`; lo mismo en las respuestas, donde los objetos conservan su `_id`
- **Escenario: las listas largas se resumen**
  - **Dado** `GET /api/projects` que devuelve 120 proyectos
  - **Cuando** se registra
  - **Entonces** la respuesta guardada contiene el total y los `_id` de los elementos, no los 120 objetos completos
- **Escenario: los archivos se registran por sus metadatos**
  - **Dado** una subida (`import-docx`) o una descarga (`export-docx`)
  - **Entonces** se guardan nombre, tipo y tamaño, nunca el contenido binario
- **Escenario: las peticiones fallidas también quedan**
  - **Dado** una petición que responde 4xx o 5xx
  - **Entonces** se guarda con su código y el cuerpo del error
- **Escenario: un fallo al escribir el registro no afecta a la respuesta**
  - **Dado** que `RequestLog.create` lanza un error
  - **Cuando** el usuario hace una petición
  - **Entonces** la respuesta llega igual y el error solo se escribe en consola
- **Escenario: eventos y peticiones quedan enlazados**
  - **Dado** un `POST /api/projects/generate`
  - **Entonces** la petición lleva un `requestId` (también en la cabecera `X-Request-Id` de la respuesta) y el evento `GENERATE_PROJECT` de `ActivityLog` guarda el mismo `requestId`
- **Escenario: inicio de sesión correcto y fallido**
  - **Dado** un usuario existente
  - **Cuando** entra con la contraseña correcta / incorrecta
  - **Entonces** se guarda `LOGIN` con su `userId` / `LOGIN_FAILED` con el correo intentado
- **Escenario: acciones del administrador**
  - **Dado** un administrador
  - **Cuando** cambia el rol de un usuario, le da IA, lo invita o lo elimina
  - **Entonces** se guarda `ADMIN_UPDATE_USER` / `ADMIN_INVITE_USER` / `ADMIN_DELETE_USER` con el usuario afectado y los valores nuevos
- **Escenario: los registros no caducan**
  - **Dado** la colección `requestlogs`
  - **Entonces** no tiene índice TTL
- **Escenario: el administrador filtra la actividad**
  - **Dado** la pestaña «Actividad» del panel
  - **Cuando** elige usuario, acción o ruta y un rango de fechas, y decide si mostrar las lecturas (`GET`)
  - **Entonces** ve los registros paginados que cumplen el filtro, puede abrir el detalle de entrada y salida de cada uno, en castellano y en catalán
- **Escenario: un usuario no administrador no puede consultarlo**
  - **Cuando** un docente llama a `GET /api/admin/audit`
  - **Entonces** recibe 403

## 3. Alternativas

| Opción | Pros | Contras |
|---|---|---|
| **A. MongoDB: middleware global de peticiones con entrada y salida saneadas + eventos de negocio (recomendada)** | Ya tenemos Mongo, copia de seguridad en cada despliegue y panel de admin; consultas por usuario, ruta y fecha con índices; cubre las rutas futuras por estar montado de forma global; sin coste ni dependencias | Crece sin límite: hay que vigilar el tamaño (ver §6) |
| B. Ficheros de log (winston/pino a disco o `docker logs`) | Muy barato de escribir | Se pierden al recrear el contenedor sin volumen; no se pueden filtrar por usuario desde el panel |
| C. Servicio externo (Loki, CloudWatch, Datadog…) | Búsqueda potente, alertas | Coste creciente al guardar para siempre, otra pieza que mantener, y datos personales de docentes saliendo a un tercero (RGPD) |
| D. Solo ampliar `ActivityLog` a mano | Registros con significado | Nunca será «toda» la actividad: cada ruta nueva puede olvidarse |

**Recomendada: A.** Dos capas complementarias:
1. **Registro de peticiones automático** (`RequestLog`, colección nueva): un middleware montado en `server.ts` delante de todas las rutas registra cualquier petición, con lo que las rutas futuras quedan cubiertas sin hacer nada. Guarda entrada y salida pasadas por un saneador genérico basado en reglas (nombres de campo secretos, longitud de textos, tamaño de listas, binarios), que no depende de conocer cada ruta.
2. **Eventos de negocio** (`ActivityLog`, la que ya existe): se completan los que faltan (inicio de sesión, administración, tokens, colaboradores, solicitudes…) y se enlazan con su petición mediante `requestId`.

Se mantienen separadas para no meter ruido en el historial de cambios del proyecto (`GET /api/projects/:id/changes`) ni en las analíticas, que cuentan acciones sobre `ActivityLog`.

### Reglas del saneador (genéricas, válidas para cualquier ruta)

| Regla | Qué se guarda |
|---|---|
| Campo con nombre sensible (`password`, `token`, `secret`, `authorization`, `cookie`, `code`, `apiKey`, `refresh…`, ampliable en una sola lista) | `"[OCULTO]"` |
| Texto de más de 500 caracteres (`LOG_MAX_STRING`) | `{ omitido: true, longitud, sha256 }`; el objeto que lo contiene conserva su `_id`, y la ruta su `:id`, como referencia |
| Lista de más de 20 elementos (`LOG_MAX_ARRAY`) | `{ total, ids }` con los `_id` de los elementos si los tienen |
| Archivos subidos (`req.file`) y respuestas binarias o descargas | `{ nombre, tipo, tamaño }` |
| Profundidad mayor de 6 niveles o lado (entrada o salida) de más de 16 KB tras sanear | Se recorta y se marca `recortado: true` |
| Stream SSE (`/api/projects/stream`) | Apertura y cierre de la conexión con su duración, no los mensajes |

Los umbrales viven en un único archivo de configuración y se pueden cambiar por variables de entorno.

## 4. Cambios por archivo

| Archivo | Cambio | Capa |
|---|---|---|
| `backend/src/models/RequestLog.ts` (nuevo) | Esquema: `requestId`, `userId`, `userEmail` (instantánea), `role`, `source` (`web`/`mcp`/`oauth`/`public`), `method`, `route` (patrón), `path`, `params`, `query`, `body`, `files`, `status`, `response`, `durationMs`, `ip`, `userAgent`, `createdAt`. Índices `{userId, createdAt}`, `{route, createdAt}`, `{createdAt}`, `{requestId}`. Sin TTL | domain |
| `backend/src/services/log-sanitizer.ts` (nuevo) | Funciones puras del saneador (§3), con su lista de campos sensibles y umbrales | domain |
| `backend/src/middlewares/request-log.middleware.ts` (nuevo) | Asigna `requestId` y `X-Request-Id`; envuelve `res.json`/`res.send` para capturar la salida; en `finish`/`close` sanea y hace `RequestLog.create(...).catch(console.error)` sin esperar | infrastructure |
| `backend/src/services/activity-log.service.ts` (nuevo) | Helper `logActivity(req, action, { projectId, details })` que añade el `requestId` y no lanza nunca; sustituye los `new ActivityLog(...).save()` repetidos | application |
| `backend/src/models/ActivityLog.ts` | Campo `requestId` (opcional) | domain |
| `backend/src/server.ts` | Montar el middleware justo después de `express.json`, delante de OAuth, `/api/auth`, `/api/mcp` y el resto | config |
| `backend/src/controllers/auth.controller.ts` | `LOGIN`, `LOGIN_FAILED`, `REGISTER`, `PASSWORD_RESET_REQUESTED`, `PASSWORD_RESET`, `ACCEPT_INVITATION` | presentation |
| `backend/src/controllers/admin.controller.ts`, `admin-invite.controller.ts` | `ADMIN_UPDATE_USER`, `ADMIN_DELETE_USER`, `ADMIN_INVITE_USER` | presentation |
| `backend/src/controllers/audit.controller.ts` (nuevo) | `getAudit` (filtros y paginación) y `getAuditEntry` (detalle con entrada y salida) | presentation |
| `backend/src/controllers/api-token.controller.ts`, `settings.controller.ts`, `solicitudes.controller.ts`, `collaboration.controller.ts` y el resto que ya escriben en `ActivityLog` | Eventos que faltan y paso al helper | presentation |
| `backend/src/routes/admin.routes.ts` | `GET /admin/audit?type=events|requests&userId&action&route&method&from&to&page` y `GET /admin/audit/:id` | presentation |
| `backend/src/tests/log-sanitizer.test.ts`, `request-log.test.ts`, `request-log-coverage.test.ts`, `activity-events.test.ts`, `admin-audit.test.ts` (nuevos) | Escenarios de §2; `request-log-coverage` recorre la pila de rutas de la app | test |
| `frontend/src/app/features/admin/components/admin-activity/` (nuevo) | Pestaña «Actividad»: filtros, tabla paginada y panel de detalle con la entrada y la salida; dividido en componentes hijos para no pasar de 200 líneas | presentation |
| `frontend/src/app/features/admin/services/admin.facade.ts` | `loadAudit(filtros)`, `loadAuditEntry(id)` | application |
| `frontend/src/app/features/admin/i18n/*` | Textos y nombres legibles de cada acción, ES y CA | presentation |
| `admin-logs` actual | Se mantiene (detalle de generaciones con modelo y tiempos) o se integra en la pestaña nueva si queda redundante | presentation |
| `documentation/registro_actividad.md` (nuevo) | Qué se registra, reglas del saneador, retención indefinida, tamaño y cómo añadir un campo sensible o un evento | docs |

No hace falta migración de datos: la colección y sus índices los crea Mongoose al arrancar.

## 5. Tareas

- [ ] Crear rama `feature/278_registro_actividad_usuarios`
- [ ] Saneador `log-sanitizer.ts` con sus tests (secretos, textos largos con hash, listas, binarios, profundidad y tamaño)
- [ ] Modelo `RequestLog` con índices, sin TTL; `requestId` en `ActivityLog`
- [ ] Middleware de peticiones con captura de la respuesta y del cierre del stream; montarlo en `server.ts` delante de todas las rutas
- [ ] Test que recorre las rutas de la app y comprueba que todas quedan registradas
- [ ] Helper `logActivity` y eventos que faltan (auth, admin, tokens, ajustes, solicitudes)
- [ ] Endpoints `GET /api/admin/audit` y `GET /api/admin/audit/:id`
- [ ] Tests backend de todos los escenarios; typecheck a 0
- [ ] Pestaña «Actividad» en el panel de administración (ES/CA), con detalle de entrada y salida y specs que pulsen los controles reales
- [ ] `documentation/registro_actividad.md`
- [ ] Suites completas, commit, push, CI, integración en `main`, seguir el despliegue y comprobar en producción que se crean registros y que no contienen secretos
- [ ] `/registrar-tarea`

## 6. Riesgos y verificación prevista

- **Privacidad (RGPD):** guardar cuerpos y respuestas para siempre amplía los datos personales guardados (nombres, correos, títulos de proyectos). Nunca se guardan secretos ni textos extensos. Solo los administradores pueden consultarlo. Una retención indefinida debe poder justificarse y conviene recogerla en la política de privacidad; queda pendiente qué hacer con los registros de un usuario que se elimina (§7).
- **Fuga de secretos:** la lista de campos sensibles es la defensa principal; se cubre con tests por cada ruta que maneja credenciales y, tras el despliegue, se revisa una muestra real en producción.
- **Crecimiento y disco del EC2:** sin caducidad, la colección crece siempre. Con los topes del saneador cada registro ocupa pocos KB (16 KB por lado como máximo); el ritmo real se medirá en producción la primera semana tras el despliegue. Además, la copia de seguridad conserva 10 copias completas y también crecen. Se añade el tamaño de la colección a las analíticas del panel. Si algún día pesa, la salida prevista es archivar meses antiguos comprimidos fuera de Mongo, sin borrar nada.
- **Rendimiento:** una inserción sin `await` por petición y un saneado acotado por los topes. Si un día pesa, se pasa a un búfer con `insertMany` cada pocos segundos sin cambiar el modelo.
- **Captura de la respuesta:** envolver `res.json`/`res.send` no debe alterar lo que recibe el cliente; los tests de todas las suites existentes lo validan. `res.download` y el SSE se registran solo por metadatos.
- **No romper el historial ni las analíticas:** los eventos nuevos usan acciones distintas y `project-changes.controller.ts` filtra por su lista; se comprobará con sus tests.
- **Límites de código:** controlador de auditoría propio; funciones ≤ 25 líneas; componente nuevo dividido en filtros, tabla y detalle.
- **Cobertura:** 90 % por archivo en frontend (80 % de funciones en `.html`) y 90 % global en backend.
- **Verificación:** `cd backend && npm run typecheck && npm test`; `cd frontend && npx eslint <archivos> && npm test`; tras el despliegue, peticiones reales (login, edición, exportación) y revisión de sus registros con `GET /api/admin/audit`.

## 7. Decisiones (aprobadas las propuestas por defecto)

- **Dirección IP:** se guarda (propuesta: sí).
- **Correo en inicios de sesión fallidos:** se guarda para detectar ataques (propuesta: sí).
- **Registros de un usuario eliminado:** se conservan tal cual o se anonimizan (se borran correo, IP y cuerpos, se mantiene el resto). Propuesta: anonimizar al eliminar la cuenta, por el derecho de supresión.
- **Umbral de «texto extenso»:** 500 caracteres (propuesta), ajustable por configuración.
