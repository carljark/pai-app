# Tarea 287: la última pantalla guarda también el proyecto abierto

## Propósito

Desde la tarea 285 la aplicación sigue al usuario entre dispositivos, pero solo recordaba la pantalla: al volver al taller desde otro dispositivo se abría sin proyecto. Ahora se guarda y se restaura también el proyecto abierto en el taller.

## Arquitectura y flujo

- **Backend:**
  - campo `lastViewProject` en `User`;
  - `PUT /me/last-view` acepta `project`, que se guarda solo con `view: 'taller'` y si es un ObjectId válido;
  - `GET` devuelve `project` solo si la pantalla guardada es el taller.
- **Frontend:**
  - `LayoutService.currentProject` refleja el proyecto de la URL. Lo actualizan la URL inicial, `switchView`, atrás/adelante y `restoreView(view, project)`, que también lo pide a `ProjectActionsService` mediante `requestedProject`.
  - `LastViewService.save(view, project)` lo envía y `RemoteLastView.project` lo recibe.
  - `LastViewSyncService` trata pantalla y proyecto como un «lugar» (`Place`): guarda cada cambio de cualquiera de los dos, detecta que el usuario se movió aunque solo cambie de proyecto y restaura el taller con otro proyecto aunque ya esté en el taller.

## Archivos modificados

1. `backend/src/models/User.ts`: `lastViewProject`.
2. `backend/src/controllers/last-view.controller.ts`: validación y respuesta con `project`.
3. `backend/src/tests/last-view.test.ts`: proyecto guardado solo en el taller y con id válido; no se devuelve fuera del taller.
4. `frontend/src/app/services/layout.service.ts` y su spec: `currentProject` y `restoreView(view, project)`.
5. `frontend/src/app/services/last-view.service.ts` y su spec.
6. `frontend/src/app/services/last-view-sync.service.ts` y su spec: comparación por lugar y casos del taller.
7. `frontend/src/app/app.facade.spec.ts`: el mock de `LayoutService` incluye `currentProject`.
8. `documentation/ultima_pantalla_usuario.md`.

## Decisiones técnicas

- **Sin comprobación de acceso en el backend:** el frontend solo abre un proyecto pedido si está en el historial del usuario (`ProjectActionsService.initRequestedProjectEffect`). Un proyecto borrado, o compartido y después retirado, no se abre y queda el taller vacío. No hace falta consultar `Project` en cada lectura de la última pantalla.
- **El proyecto viene de la URL:** todos los cambios de proyecto pasan por `switchView('taller', id)`, o llegan por la URL o el historial, así que el `LayoutService` lo conoce sin depender de `ProjectsFacade`.
- **La caché local sigue guardando solo la pantalla:** al iniciar sesión aparece el taller al instante y el proyecto llega con la respuesta del servidor.
- **Sin migración:** campo opcional; los usuarios existentes reciben `project: null`.

## Verificación

- Backend: `npm run typecheck` a 0 errores; `./scripts/test-backend-docker.sh --coverage` con 58 archivos y 686 tests en verde, y un 99,06 % de cobertura de sentencias.
- Frontend: ESLint y typecheck a 0; `npm test` con 161 archivos y 1380 tests en verde, y umbrales de cobertura cumplidos.
