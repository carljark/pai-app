# Tarea 273: Notificaciones y errores de generación con claves en lugar de texto

Plan: [`planes/273_plan_notificaciones_con_claves.md`](../planes/273_plan_notificaciones_con_claves.md).

## Propósito

La tarea 269 tradujo las notificaciones en el frontend comparando texto en castellano:

- con un diccionario de títulos exactos del backend;
- con expresiones regulares sobre los mensajes de error.

Si se retocaba una frase en el backend, la traducción se rompía sin que fallara ningún test. Además, el error de las tarjetas del historial y del área personal salía siempre en castellano.

Ahora el backend envía y guarda **códigos estables con parámetros**, y el frontend traduce solo por código.

## Arquitectura

```
ai.service ── withErrorCode() ──► Error { message (castellano), errorCode, errorParams }
     │
queue.service.saveProjectError ──► Project { errorDetail, errorCode, errorParams }
     │
queue-notifications ──► Notification { kind, title, message, errorCode, errorParams } + SSE
     │
frontend: mappers ──► notification-text.ts (KIND_TITLES, ERROR_TEXTS) ──► texto en el idioma activo
```

- **Códigos de error** (`backend/src/services/ai-error-code.ts`):
  - `AI_INVALID_KEY` `{ providers }`;
  - `AI_ALL_FAILED` `{ lastError, cause? }`;
  - `AI_TIMEOUT` `{ provider }`.

  Los parámetros son identificadores (`openrouter`, `gemini`), no nombres para mostrar. El frontend pone la etiqueta.
- **Tipo de aviso** (`kind`): `queued`, `requeued`, `generating`, `generated` o `error`. Los asignan:
  - la cola (`queue-notifications.ts`);
  - `generateProject` (`queued`);
  - `reenqueueProject` (`requeued`; además borra el código anterior).
- **Textos de respaldo:** `title`, `message` y `errorDetail` siguen en castellano para:
  - los registros;
  - el panel de administración;
  - el servidor MCP;
  - los clientes antiguos.
- **Sin código, el texto tal cual.** El frontend no compara ningún texto: un `kind` o `errorCode` desconocido o ausente muestra `title`/`errorDetail` sin traducir.

## Archivos

### Backend

| Archivo | Cambio |
|---|---|
| `services/ai-error-code.ts` (nuevo) | `withErrorCode`, `errorCodeOf`, `allProvidersFailedCode` y `errorCodeFromText`. Esta última solo la usa la migración. |
| `services/ai.service.ts` | Los timeouts de Gemini y OpenRouter y el error final de la cascada llevan código. |
| `services/queue-notifications.ts` (nuevo) | Avisos de la cola, sacados de `queue.service.ts` (225 → 174 líneas), con `kind` y el código en el SSE de error. |
| `services/queue.service.ts` | `saveProjectError` guarda `errorCode` y `errorParams`. |
| `services/notification.service.ts` | Acepta y difunde `kind`, `errorCode` y `errorParams`. Escribe `null` para borrar el código al reintentar. |
| `controllers/project.controller.ts` | `kind` al crear y al reencolar. Borra el código al reintentar. |
| `controllers/notification.controller.ts` | El relleno inicial de notificaciones copia el código del proyecto. |
| `models/Project.ts`, `models/Notification.ts` | Campos nuevos. |
| `migrations/55_codigos_notificaciones.ts` (nueva) | Deduce `kind` a partir de `title` y el código a partir de `errorDetail`/`message`. Solo rellena campos vacíos y no toca los textos, así que se puede reejecutar. |

Tests:

- `ai-error-code.test.ts` y `migration-55.test.ts` (nuevos);
- `ai.service`, `queue.service`, `notifications`, `projects` (reintento) y `collaboration`.

### Frontend

| Archivo | Cambio |
|---|---|
| `notifications/models/notification.model.ts` | `NotificationKind`, `GenerationErrorCode` y `GenerationErrorFields` en las interfaces. |
| `notifications/mappers/notification.mapper.ts` | Copia `kind` y el código, de la notificación, del evento o de su proyecto. Las metas de los eventos sin notificación llevan `kind`. |
| `notifications/utils/notification-text.ts` | Tablas `KIND_TITLES` y `ERROR_TEXTS`, tipadas por código. Nuevas `translateGenerationError` y `projectErrorText`. Se eliminan `BACKEND_TITLES` y las expresiones regulares. |
| `recent-activity-modal`, `history-project-card`, `personal-view`, `project-actions.service` | Muestran el error y el título traducidos por código. |
| `projects/models/project.model.ts`, `projects/mappers/projects.mapper.ts` | `errorCode` y `errorParams` en `Project`. |

Specs:

- `notification-text.spec.ts`, reescrito por código;
- modal de actividad, tarjeta del historial, área personal y fachada, cada uno con un caso por código;
- además, un test que escribe en el buscador del área personal para cubrir su `[(ngModel)]`.

## Decisiones

- **Códigos semánticos, no claves de i18n en el backend.** El backend no conoce los nombres de las traducciones de Angular. Los códigos sirven también para los registros y el servidor MCP.
- **Migración en lugar de respaldo por texto en el frontend.** La comparación de texto se hace una sola vez, en la migración, con las mismas reglas que tenía el frontend. Así desaparece del frontend.
- **`cause` en `AI_ALL_FAILED`:** si el último error tiene código, por ejemplo un timeout, se traduce. Si no, se muestra el texto técnico.
- **Fuera de alcance:** `getDisplayTitle` del historial y del área personal sigue reconociendo los títulos genéricos de proyecto («Proyecto Generado», «Proyecto Integrador»…). Es el nombre por defecto de un proyecto, no una notificación.

## Verificación

- Backend:
  - typecheck limpio;
  - en local pasan `ai-error-code`, `ai-key-error`, `ai.service` y `queue.service`;
  - la suite completa, con la migración y Mongo, en el CI.
- Frontend:
  - ESLint, `ngc` y `tsc` limpios;
  - `npm test`: 1292 tests y cobertura del 90 % global y por archivo.
