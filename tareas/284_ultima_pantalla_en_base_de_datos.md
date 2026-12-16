# Tarea 284: última pantalla del usuario en base de datos

## Propósito

La tarea 283 guardó la última pantalla por usuario, pero solo en el `localStorage` del navegador. Ahora se guarda también en el usuario de MongoDB, así que cada usuario vuelve a su última pantalla aunque entre desde otro ordenador o desde el móvil. Detalle del funcionamiento en `documentation/ultima_pantalla_usuario.md`.

## Arquitectura y flujo

- **Backend:**
  - campo `lastView` en `User`;
  - `GET` y `PUT /api/users/me/last-view`, con el mismo patrón que `/me/onboarding`;
  - validación contra `LAST_VIEWS`; `admin` solo se acepta de administradores.
- **Frontend:**
  - `LastViewService` hace las llamadas HTTP.
  - `LastViewSyncService` pide la pantalla al iniciar sesión, o al abrir sin pantalla en la URL, y guarda cada cambio de pantalla.
  - `LayoutService` expone `openedFromUrl` y `restoreView()`, que pasa por `canOpenView`.
  - La caché por usuario en `localStorage` de la tarea 283 se mantiene para mostrar la pantalla sin esperar al servidor.

## Archivos modificados

1. `backend/src/data/app-views.ts` (nuevo): pantallas que se pueden recordar.
2. `backend/src/controllers/last-view.controller.ts` (nuevo): `getLastView` y `updateLastView`.
3. `backend/src/models/User.ts`: campo `lastView`.
4. `backend/src/routes/user.routes.ts`: rutas `/me/last-view`.
5. `backend/src/tests/last-view.test.ts` (nuevo): lectura, guardado, validación, administración, 404, 500 y sesión.
6. `frontend/src/app/services/last-view.service.ts` (nuevo) y su spec.
7. `frontend/src/app/services/last-view-sync.service.ts` (nuevo) y su spec.
8. `frontend/src/app/services/layout.service.ts`: `openedFromUrl` y `restoreView()`; tests en su spec.
9. `frontend/src/app/services/app-session.service.ts`: instancia `LastViewSyncService`.
10. `documentation/ultima_pantalla_usuario.md` (nuevo).

## Decisiones técnicas

- **Sin migración:** el campo es opcional. Un usuario sin `lastView` recibe `null` y empieza en su caché local o en el inicio.
- **Servicio de sincronización aparte de `LayoutService`:** `LayoutService` sigue sin depender de `HttpClient`, así que los muchos specs que lo crean real no necesitan proveedores HTTP.
- **No se guarda hasta conocer la pantalla del servidor:** si no, el `PUT` con la pantalla en caché podía llegar antes que el `GET` y sobrescribir la del otro dispositivo.
- **Se respeta la navegación del usuario:** si cambia de pantalla mientras llega la respuesta, se guarda la suya en vez de aplicar la del servidor.
- **Contador de sesión:** descarta respuestas de una sesión anterior, incluso del mismo usuario (cerrar sesión y volver a entrar).
- **La URL manda al recargar:** al abrir con `?view=...` no se consulta el servidor, igual que antes con la caché local.
- **Un `PUT` por cambio de pantalla:** la operación es pequeña e idempotente y los fallos se ignoran.

## Verificación

- Backend: `npm run typecheck` a 0 errores. Los tests con MongoDB se ejecutan en el CI: este equipo no puede ejecutar `mongodb-memory-server`.
- Frontend: ESLint y typecheck a 0; `npm test` con 161 archivos y 1371 tests en verde, y umbrales de cobertura cumplidos.
