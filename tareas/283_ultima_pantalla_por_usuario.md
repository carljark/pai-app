# Tarea 283: última pantalla guardada por usuario

## Propósito

La aplicación recuerda la última pantalla para abrirla en el siguiente acceso. Hasta ahora la guardaba en una sola clave de `localStorage` (`pai_view`) y en la URL (`?view=...`), compartidas por todos los usuarios del navegador. Si un administrador cerraba sesión en la administración, el siguiente usuario (no administrador) entraba en `?view=admin` y veía una página en blanco, porque `app.html` solo pinta esa vista a los administradores.

Ahora cada usuario tiene su propia última pantalla, y la administración nunca se abre a quien no tenga ese rol.

## Arquitectura y flujo

- `frontend/src/app/services/view-memory.ts` (nuevo) agrupa la persistencia:
  - `userViewKey(user)`: clave `pai_view:<id>` (`_id` o, en respuestas antiguas, `id`).
  - `canOpenView(view, user)`: la vista `admin` exige `role === 'admin'`.
  - `readSavedView(user)`: lee la última pantalla del usuario si la puede abrir. La primera vez adopta la clave antigua `pai_view` y siempre la borra, para que no la herede otro usuario.
  - `saveView(user, view)`: guarda la pantalla salvo sin sesión o en vistas de un solo uso (`oauth-consent`).
- `LayoutService`:
  - Guarda la pantalla en `applyView` (antes lo hacía un `effect`), con el usuario actual.
  - Un `effect` sobre `AuthFacade.currentUser` detecta el cambio de usuario:
    - **Cierre de sesión** (voluntario, caducidad o cuenta eliminada): vuelve a `home` y sustituye la URL por `?view=home`.
    - **Inicio de sesión de otro usuario:** abre la última pantalla de ese usuario (o `home`) sin proyecto y sustituye la URL.
    - **Mismo usuario con otros permisos** (token renovado): si ya no puede ver la pantalla actual (p. ej. pierde el rol de administrador), vuelve a `home`.
  - La URL inicial y los botones atrás/adelante siguen mandando, pero pasan por `canOpenView`: el historial del navegador puede conservar entradas del usuario anterior.
- `view-route.ts` exporta `isAppView`.

## Archivos modificados

1. `frontend/src/app/services/view-memory.ts`: nuevo.
2. `frontend/src/app/services/layout.service.ts`: última pantalla por usuario, reacción al cambio de usuario y filtro de la administración.
3. `frontend/src/app/services/view-route.ts`: exporta `isAppView`.
4. `frontend/src/app/services/layout.service.spec.ts`: claves por usuario y tests nuevos (clave antigua, sin sesión, cambio de usuario, usuario sin pantalla guardada, administración para no administradores, pérdida del rol).
5. `auth-form`, `forgot-password` y `set-password` (`*.component.spec.ts`): sus mocks de `AuthFacade` incluyen `currentUser`, que ahora lee `LayoutService`.

## Decisiones técnicas

- **Persistencia en `localStorage` del navegador, no en el backend:** cubre el caso pedido (varios usuarios en el mismo navegador) sin endpoint ni migración. Un usuario que cambia de navegador empieza en el inicio, igual que antes.
- **Guardado imperativo en `applyView` en lugar de `effect`:** con un efecto, al cambiar de usuario podía escribirse la pantalla del usuario anterior bajo la clave del nuevo, según el orden de ejecución de los efectos.
- **Al cerrar sesión no se guarda `home`:** la última pantalla del usuario que sale se conserva para su próximo acceso.
- **Al iniciar sesión se descarta el proyecto de la URL:** el taller del usuario anterior podía apuntar a un proyecto ajeno.
- **Adopción de la clave antigua:** al desplegar, el usuario con la sesión abierta conserva su última pantalla. Sin sesión se descarta.

## Verificación

- ESLint y typecheck (`ngc`, `tsc` de specs): 0 hallazgos.
- `cd frontend && npm test`: 159 archivos, 1360 tests en verde y umbrales de cobertura cumplidos.
- Backend sin cambios; su suite se ejecuta en el CI.
