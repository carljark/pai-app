# Última pantalla del usuario

Plappin abre en cada acceso la última pantalla que usó el usuario, también desde otro ordenador o desde el móvil.

## Dónde se guarda

| Lugar | Clave | Para qué |
|---|---|---|
| MongoDB, usuario | `lastView`, `lastViewProject`, `lastViewDevice`, `lastViewAt` | Fuente de verdad, común a todos los dispositivos: pantalla, proyecto abierto en el taller, navegador que la guardó y cuándo. |
| `localStorage` | `pai_view:<id de usuario>` | Caché del navegador: la pantalla aparece al instante, antes de la respuesta del servidor. |
| `localStorage` | `pai_device` | Identificador aleatorio del navegador, compartido por sus pestañas. |
| `sessionStorage` | `pai_view_at` | Fecha (del servidor) de la última pantalla que conoce la pestaña. Sobrevive a recargas y a pestañas restauradas. |
| URL | `?view=...&project=...` | Recargas, enlaces y botones atrás/adelante. |

La clave antigua `pai_view`, compartida por todos los usuarios del navegador, se adopta una vez para el usuario con la sesión abierta y después se borra (tarea 283).

## API

- `GET /api/users/me/last-view` → `{ view, device, project, updatedAt }`. `view` es `null` si no hay pantalla guardada o si el valor ya no es válido; `project` solo acompaña al taller.
- `PUT /api/users/me/last-view` con `{ view, device?, project? }` → `{ view, device, project, updatedAt }`. El proyecto se guarda solo con el taller y si es un ObjectId válido; si no, `null`. `updatedAt` lo pone el servidor, para no depender del reloj de cada dispositivo; un `device` no válido (vacío o de más de 64 caracteres) se guarda como `null`. Responde 400 con pantallas desconocidas o de un solo uso (`oauth-consent`), y con `admin` si quien la envía no es administrador.

Las pantallas válidas están en `backend/src/data/app-views.ts`, que debe coincidir con `AppView` del frontend (`frontend/src/app/services/view-route.ts`) sin las pantallas de un solo uso.

## Flujo en el frontend

- `LayoutService` muestra la pantalla y la guarda en la caché local. Reacciona al cambio de usuario:
  - **Al cerrar sesión** vuelve al inicio.
  - **Al iniciar sesión** abre la pantalla en caché de ese usuario, o el inicio si no tiene.
  - **Si el usuario pierde un permiso**, sale de la pantalla que ya no puede ver.

  Nunca abre la administración a quien no es administrador, venga la pantalla de la caché, de la URL, del historial o del servidor.
- `LastViewSyncService` (lo instancia `AppSessionService`) sincroniza con el backend en dos modos:
  - **`login`**, al iniciar sesión o al abrir la aplicación sin pantalla en la URL: aplica la pantalla del servidor.
  - **`resume`**, con la pestaña ya abierta: recargada o restaurada por el navegador con `?view=` en la URL, o de nuevo visible (`visibilitychange`). Solo aplica la pantalla del servidor si se cumplen las tres condiciones:
    - es más reciente que la marca de la pestaña (`pai_view_at`);
    - se guardó desde **otro navegador** (`device` distinto), para no arrastrar al usuario entre sus pestañas;
    - la pestaña ya tenía marca. Sin ella, la pestaña se abrió con un enlace y se respeta.
  - En ambos modos no se aplica nada si el usuario se movió mientras llegaba la respuesta.
  - Cada cambio de pantalla se envía con `PUT /last-view` y la respuesta actualiza la marca de la pestaña. No se guarda mientras se espera la lectura inicial, para no pisar la pantalla del servidor. Los errores de red se ignoran: la pantalla es una comodidad, no un dato crítico.
  - Las respuestas de una sesión anterior se descartan: un contador cambia en cada inicio y cierre de sesión.
- **Proyecto del taller** (tarea 287):
  - `LayoutService.currentProject` refleja el proyecto de la URL (`?view=taller&project=<id>`). Lo actualizan la navegación, el historial y `restoreView(view, project)`, y es `null` fuera del taller.
  - La sincronización trata pantalla y proyecto como un único «lugar»: cambiar de proyecto dentro del taller también se guarda. Si el servidor tiene otro proyecto, se abre aunque ya se esté en el taller.
  - El backend no comprueba el acceso al proyecto. `restoreView` lo pide con `requestedProject`, y `ProjectActionsService` solo lo abre si está en el historial del usuario. Un proyecto borrado o al que ya no tiene acceso simplemente no se abre: queda el taller sin proyecto.
