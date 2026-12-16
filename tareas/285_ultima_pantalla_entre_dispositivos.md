# Tarea 285: seguir al usuario entre dispositivos con la pestaña abierta

## Propósito

La tarea 284 guardaba la última pantalla en el usuario, pero solo la consultaba al iniciar sesión o al abrir la aplicación **sin** pantalla en la URL. Si el navegador conservaba la pestaña (abierta en segundo plano, o restaurada al arrancar con `?view=...`), mandaba la URL y nunca se preguntaba al servidor. Así, el usuario a menudo no recuperaba lo que había hecho en otro dispositivo.

## Arquitectura y flujo

- **Backend:** el usuario guarda también `lastViewDevice` (id aleatorio del navegador que envía el frontend) y `lastViewAt` (fecha del servidor). `GET` y `PUT /me/last-view` devuelven `{ view, device, updatedAt }`.
- **Frontend:**
  - `view-memory.ts`:
    - `deviceId()`: id del navegador en `localStorage` (`pai_device`);
    - `tabViewMark()` y `setTabViewMark()`: fecha de la última pantalla que conoce la pestaña, en `sessionStorage` (`pai_view_at`).
  - `LastViewService` envía el `device` en el `PUT` y devuelve `RemoteLastView`.
  - `LastViewSyncService` tiene dos modos:
    - `login`: aplica siempre la pantalla del servidor.
    - `resume`: se usa al abrir con pantalla en la URL y cada vez que la pestaña vuelve a ser visible. Aplica la pantalla del servidor solo si es más reciente que la marca de la pestaña y viene de otro navegador.

  Detalle completo en `documentation/ultima_pantalla_usuario.md`.

## Archivos modificados

1. `backend/src/models/User.ts`: `lastViewDevice` y `lastViewAt`.
2. `backend/src/controllers/last-view.controller.ts`: respuesta `{ view, device, updatedAt }`, con el dispositivo validado.
3. `backend/src/tests/last-view.test.ts`: formato nuevo y test de dispositivos no válidos.
4. `frontend/src/app/services/view-memory.ts`: id del navegador y marca de la pestaña.
5. `frontend/src/app/services/last-view.service.ts` y su spec.
6. `frontend/src/app/services/last-view-sync.service.ts` y su spec: modos `login` y `resume`, y comprobación al volver a la pestaña.
7. `documentation/ultima_pantalla_usuario.md`.

## Decisiones técnicas

- **Fecha del servidor, no del cliente:** las marcas se comparan siempre con fechas del servidor (`toISOString`, comparables como texto). Así no influyen los relojes desajustados de cada dispositivo.
- **`sessionStorage` para la marca:** es propia de cada pestaña y sobrevive a recargas y a pestañas restauradas. Una pestaña nueva abierta con un enlace no tiene marca, y el enlace se respeta.
- **Solo cambios de otro navegador:** con dos pestañas del mismo navegador, volver a una no la lleva a la pantalla de la otra.
- **Comprobación al volver a la pestaña (`visibilitychange`):** cubre la pestaña que sigue abierta todo el tiempo, sin sondeo periódico. El coste es un `GET` cada vez que la pestaña vuelve a primer plano.
- **Sin migración:** los campos nuevos son opcionales. Los usuarios con `lastView` de la tarea 284 reciben `device` y `updatedAt` a `null`, lo que equivale a una fecha antigua.

## Verificación

- Backend: `npm run typecheck` a 0 errores. Los tests con MongoDB se ejecutan en el CI.
- Frontend: ESLint y typecheck a 0; `npm test` con 161 archivos y 1374 tests en verde, y umbrales de cobertura cumplidos.
