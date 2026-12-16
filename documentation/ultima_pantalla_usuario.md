# Última pantalla del usuario

Plappin abre en cada acceso la última pantalla que usó el usuario, también desde otro ordenador o desde el móvil.

## Dónde se guarda

| Lugar | Clave | Para qué |
|---|---|---|
| MongoDB, usuario | `lastView` | Fuente de verdad, común a todos los dispositivos. |
| `localStorage` | `pai_view:<id de usuario>` | Caché del navegador: la pantalla aparece al instante, antes de la respuesta del servidor. |
| URL | `?view=...&project=...` | Recargas, enlaces y botones atrás/adelante. |

La clave antigua `pai_view`, compartida por todos los usuarios del navegador, se adopta una vez para el usuario con la sesión abierta y después se borra (tarea 283).

## API

- `GET /api/users/me/last-view` → `{ view: string | null }`. Devuelve `null` si no hay pantalla guardada o si el valor ya no es válido.
- `PUT /api/users/me/last-view` con `{ view }` → `{ view }`. Responde 400 con pantallas desconocidas o de un solo uso (`oauth-consent`), y con `admin` si quien la envía no es administrador.

Las pantallas válidas están en `backend/src/data/app-views.ts`, que debe coincidir con `AppView` del frontend (`frontend/src/app/services/view-route.ts`) sin las pantallas de un solo uso.

## Flujo en el frontend

- `LayoutService` muestra la pantalla y la guarda en la caché local. Reacciona al cambio de usuario:
  - **Al cerrar sesión** vuelve al inicio.
  - **Al iniciar sesión** abre la pantalla en caché de ese usuario, o el inicio si no tiene.
  - **Si el usuario pierde un permiso**, sale de la pantalla que ya no puede ver.

  Nunca abre la administración a quien no es administrador, venga la pantalla de la caché, de la URL, del historial o del servidor.
- `LastViewSyncService` (lo instancia `AppSessionService`) sincroniza con el backend:
  - Al iniciar sesión, o al abrir la aplicación sin pantalla en la URL, pide `GET /last-view`. Si el usuario no se ha movido mientras llegaba la respuesta, aplica la pantalla con `LayoutService.restoreView`.
  - Al recargar con pantalla en la URL no pregunta: manda la URL.
  - Cada cambio de pantalla se envía con `PUT /last-view`, salvo mientras espera la lectura inicial, para no pisar la pantalla del servidor con la de la caché. Los errores de red se ignoran: la pantalla es una comodidad, no un dato crítico.
  - Las respuestas de una sesión anterior se descartan: un contador cambia en cada inicio y cierre de sesión.
