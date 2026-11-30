# Tarea 263: Cambios de permisos aplicados al momento en la sesión

## Propósito

Con la sesión deslizante (tarea 261), el token solo se renovaba con los datos actuales del usuario cuando tenía más de un día. Si un administrador cambiaba el rol o el permiso de IA de alguien, el cambio podía tardar hasta un día en llegar a su sesión, tanto en pantalla como en lo que el backend le permitía hacer. Objetivo: que el cambio llegue en cuanto se hace, con una red de seguridad corta si el aviso se pierde.

## Arquitectura y flujo

1. **Aviso desde el backend.** El administrador cambia permisos (`PUT /api/admin/users/:id/role`) o borra un usuario (`DELETE /api/admin/users/:id`), ya sea desde la web o desde la herramienta MCP, que usa la misma API. Entonces `notifySessionChanged(userId)` hace dos cosas:
   - anota en memoria el instante del cambio (`markSessionChanged`);
   - envía el evento SSE `{ type: 'SESSION_CHANGED' }` a las pestañas abiertas de ese usuario (`sendToUser`).
2. **Petición desde el frontend.** `NotificationsFacade` recibe el evento y llama a `AuthFacade.syncSession()`, que pide `GET /api/users/me/session`.
3. **Renovación del token.** `authMiddleware` ve que el token se emitió antes del cambio (`iat <= changedAt`) y lo renueva con los datos de Mongo en `X-Refreshed-Token`. El interceptor lo guarda y `storeRefreshedToken` actualiza `currentUser`, así que la interfaz cambia al momento.
   - Si el usuario se ha borrado, la renovación devuelve 401 y el interceptor cierra la sesión con el aviso de sesión caducada.
4. **Red de seguridad: umbral de 15 minutos.** `SESSION_REFRESH_AFTER_SECONDS` baja de 24 h a **15 minutos**. Cubre los casos sin aviso:
   - pestaña cerrada o desconectada del SSE;
   - backend reiniciado, que pierde el mapa en memoria;
   - cambios hechos fuera de la API, por ejemplo con una migración.

   La telemetría hace una petición `HttpClient` por minuto mientras la app está abierta, así que la renovación llega sola.

Además del aviso SSE, el mapa en memoria hace que **cualquier** token anterior al cambio (otra pestaña u otro dispositivo) se renueve en su siguiente petición. Los tokens emitidos después del cambio no se renuevan.

## Archivos modificados

1. `backend/src/middlewares/session-token.ts`:
   - umbral de 15 minutos;
   - mapa en memoria de cambios (`markSessionChanged`, `clearSessionChanges`) con poda de las entradas ya cubiertas por el umbral;
   - `needsRefresh` tiene en cuenta los cambios.
2. `backend/src/services/session-sync.service.ts` (nuevo): `notifySessionChanged`, que anota el cambio y envía el aviso SSE.
3. `backend/src/controllers/admin.controller.ts`: llama a `notifySessionChanged` al cambiar permisos y al borrar un usuario.
4. `backend/src/controllers/user.controller.ts` y `backend/src/routes/user.routes.ts`: `GET /api/users/me/session`, una comprobación ligera de la sesión que pasa por el middleware.
5. `backend/src/tests/session.test.ts`: umbral, cambios anotados, poda, aviso SSE con renovación inmediata, borrado con 401 y endpoint de sesión.
6. `frontend/src/app/features/auth/services/auth.facade.ts`: `syncSession()`.
7. `frontend/src/app/features/notifications/services/notifications.facade.ts`: trata el evento `SESSION_CHANGED`.
8. Specs de `auth.facade` y `notifications.facade`.

## Decisiones técnicas

- **Mapa en memoria en lugar de un campo en Mongo** (p. ej. `sessionVersion`). Consultar Mongo en cada petición para comparar versiones sería costoso. El backend es un único proceso (un contenedor en el EC2), así que el mapa basta, y lo que se pierda al reiniciar lo recoge el umbral de 15 minutos. Si algún día hubiera varias réplicas, habría que mover el mapa a Mongo o Redis.
- **Comparación por `iat` y no un indicador que se borra tras renovar.** Con un indicador, la primera pestaña que renovara lo consumiría y las demás sesiones del usuario seguirían con el token antiguo. `iat <= changedAt` incluye el mismo segundo del cambio, porque `iat` tiene resolución de segundos. Como mucho supone renovar un token de más.
- **Coste del umbral de 15 minutos:** una consulta `findById` por usuario activo cada 15 minutos, despreciable.
- **SSE ya existente** (`sse.service`): no hace falta ningún canal nuevo, y el SSE solo está conectado con sesión iniciada.
- Los tokens internos del MCP (5 minutos) también se renuevan tras un cambio de permisos. En ellos solo importa que `req.user` lleve los datos nuevos; la cabecera se ignora.
- `notifications.facade.ts` pasa de 206 a 211 líneas. Es un servicio y el cambio es mínimo, pero conviene dividirlo si vuelve a crecer.

## Verificación

- `cd backend && npm run typecheck`: 0 errores. `cd backend && npm test`: 47 archivos y 603 tests en verde, con los umbrales de cobertura cumplidos.
- `cd frontend`: `npx eslint` sobre los archivos tocados, `npx ngc -p tsconfig.app.json --noEmit` y `npx tsc -p tsconfig.spec.json --noEmit`, sin errores. `npm test`: 139 archivos, 1251 tests en verde y 1 omitido. Cobertura cumplida y `check-zoneless` superado.
- Prueba manual con dos usuarios reales en producción: no realizada. Requiere cambiar permisos de una cuenta real; el flujo completo queda cubierto por los tests de integración del backend y los unitarios del frontend.
