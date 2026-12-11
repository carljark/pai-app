# Plan 273: Notificaciones y errores de generación con claves en lugar de texto

> **Fecha:** 11 de diciembre de 2026
> **Estado:** Implementado (tarea 273)
> **Partes afectadas:** backend / frontend / migraciones / despliegue

---

## 1. Objetivo

El frontend traduce las notificaciones comparando texto en castellano. Lo hace en `frontend/src/app/features/notifications/utils/notification-text.ts` (tarea 269), de dos formas:

- con un diccionario de títulos exactos (`'Proyecto en Cola'` → `notifTitleQueued`…);
- con expresiones regulares sobre los mensajes de error («Fallaron todos los proveedores…», «La clave de API de X no es válida…», «Timeout en X»).

Si alguien retoca una frase en el backend, la traducción se rompe sin que falle ningún test. Además, los errores que se muestran en las tarjetas del historial y del área personal salen siempre en castellano.

El objetivo es que el backend envíe y guarde **códigos estables con parámetros**, y que el frontend traduzca solo por código. Los textos en castellano se conservan para los registros y el panel de administración.

## 2. Escenarios

- **Escenario: título por código.** Dado un proyecto que acaba de generarse, cuando llega la notificación con `kind: 'generated'`, entonces el título es `notifTitleGenerated` en el idioma activo, sea cual sea el `title` guardado.
- **Escenario: clave no válida.** Dado que falla toda la cascada con la clave de OpenRouter rechazada, cuando se guarda el error, entonces el proyecto y la notificación tienen `errorCode: 'AI_INVALID_KEY'` y `errorParams: { providers: ['openrouter'] }`, y el aviso dice «La clau d'API d'OpenRouter…» en catalán.
- **Escenario: todos los proveedores fallan.** Dado un error final que no es de clave, entonces `errorCode` es `'AI_ALL_FAILED'` y `errorParams.lastError` lleva el último error técnico, que se muestra tal cual dentro del texto traducido.
- **Escenario: tiempo agotado.** Dado un timeout de OpenRouter, entonces `errorCode` es `'AI_TIMEOUT'` con `{ provider: 'openrouter' }`.
- **Escenario: error desconocido.** Dado un error sin código, entonces se muestra `errorDetail` tal cual, como ahora.
- **Escenario: error en la tarjeta del proyecto.** Dado un proyecto en error con `errorCode`, cuando se ve en el historial o en el área personal, entonces el error sale en el idioma activo.
- **Escenario: datos antiguos migrados.** Dadas las notificaciones y los proyectos guardados antes del cambio, cuando se ejecuta la migración, entonces tienen `kind`/`errorCode` deducidos de su texto, y el frontend ya no necesita comparar texto.

## 3. Alternativas

1. **Claves de i18n del frontend directamente en el backend** (`titleKey: 'notifTitleGenerated'`). Es lo más simple, pero acopla el backend a los nombres internos de las traducciones de Angular.
2. **Códigos semánticos neutrales (recomendada).** Por ejemplo, `kind: 'queued' | 'requeued' | 'generating' | 'generated' | 'error'` y `errorCode: 'AI_INVALID_KEY' | 'AI_ALL_FAILED' | 'AI_TIMEOUT'`, más `errorParams`. El frontend asigna cada código a su traducción con una tabla tipada. El backend no conoce el i18n, los códigos sirven también al servidor MCP y a los registros, y TypeScript avisa si falta una traducción.
3. **Mantener el reconocimiento de texto en el frontend como respaldo** para los datos antiguos. Funciona, pero deja vivo justo lo que se quiere quitar. Es mejor una **migración única** que deduzca los códigos en el backend a partir del texto de los datos existentes, y borrar las expresiones regulares del frontend.

## 4. Cambios por archivo

| Archivo | Cambio | Capa |
|---|---|---|
| `backend/src/services/ai-error-codes.ts` (nuevo, o ampliar `ai-key-error.ts`) | Tipo `AiErrorCode` y `attachErrorCode(error, code, params)`. Los errores de clave, de timeout y de todos los proveedores llevan `code` y `params`. | domain |
| `backend/src/services/ai.service.ts` | Marca con código los errores de timeout (Gemini y OpenRouter) y el error final de la cascada. Los mensajes en castellano no cambian. | application |
| `backend/src/models/Project.ts` | `errorCode: String`, `errorParams: Mixed`. | infrastructure |
| `backend/src/models/Notification.ts` | `kind: String`, `errorCode: String`, `errorParams: Mixed`. | infrastructure |
| `backend/src/services/notification.service.ts` | `NotificationExtra` y `buildUpdateData` aceptan `kind`, `errorCode` y `errorParams`. El `broadcast` los incluye. | application |
| `backend/src/services/queue.service.ts` | `saveProjectError` guarda `errorCode`/`errorParams`. Cada `syncProjectNotification` lleva su `kind`. El evento SSE `PROJECT_ERROR` incluye el código. Al reintentar, se limpian los campos. | application |
| `backend/src/controllers/project.controller.ts` | `kind: 'queued'` al crear y `kind: 'requeued'` al reencolar. Limpia `errorCode` al reintentar. | presentation |
| `backend/src/migrations/55_codigos_notificaciones.ts` (nuevo) | Deduce `kind` a partir del `title` y `errorCode`/`errorParams` a partir de `errorDetail`, con las mismas reglas que hoy tiene el frontend. Solo rellena campos vacíos, así que se puede reejecutar. | migraciones |
| `frontend/.../notifications/models/notification.model.ts` y `notification.mapper.ts` | Campos `kind`, `errorCode` y `errorParams` desde la base de datos y el SSE. | domain |
| `frontend/.../notifications/utils/notification-text.ts` | Tablas `KIND_TITLES` y `ERROR_TEXTS` por código. Se eliminan `BACKEND_TITLES` y las expresiones regulares. Sin código, el título o el error se muestra tal cual. | application |
| `frontend/.../projects/mappers/projects.mapper.ts` y modelo | `errorCode` y `errorParams` en `Project`. | domain |
| `frontend/.../history-project-card`, `personal-view` y `recent-activity-modal` | Muestran el error con la función común traducida por código. | presentation |
| `frontend/.../projects/services/project-actions.service.ts` | `viewPastProject` de un proyecto en error usa el mismo texto traducido. | application |
| Tests del backend y specs del frontend | Escenarios de §2. | tests |
| `documentation/configuracion_esfuerzo_razonamiento_ia.md` | Sección sobre los códigos de error. | docs |

## 5. Tareas

- [ ] Backend: códigos de error de IA y tests unitarios (`ai-key-error.test.ts`, `ai.service.test.ts`).
- [ ] Backend: campos nuevos en `Project` y `Notification`, y su propagación en la cola, los controladores y el SSE, con sus tests (`queue.service.test.ts`, `projects.test.ts` y el de notificaciones).
- [ ] Migración 55, con test sobre datos antiguos (títulos y los tres tipos de error), reejecutable.
- [ ] Frontend: modelos y mappers; `notification-text.ts` por código, sin comparar texto; tarjetas y modal.
- [ ] Specs ES/CA de cada código y de la vía sin código.
- [ ] Typecheck y lint, las suites completas, CI de la rama, integración en `main`, despliegue y comprobación de la migración en producción.
- [ ] Registro en `tareas/273_*.md` y documentación.

## 6. Riesgos y verificación prevista

- **Migración de datos:** solo rellena campos vacíos y no toca `title`, `message` ni `errorDetail`, así que es reversible e idempotente. El despliegue hace antes una copia de seguridad de Mongo. Se comprobará en producción, en solo lectura, cuántos documentos quedan con código.
- **Compatibilidad en el despliegue:** si el frontend nuevo recibe un evento sin código, por ejemplo uno anterior a la migración, muestra el texto original sin traducir. Nunca rompe.
- **Paridad ES/CA:** las tablas por código son `Record<Code, keyof NotificationTexts>`, así que TypeScript exige traducción para cada código.
- **Límites:** `notification-text.ts` se queda corto al quitar las expresiones regulares. Vigilar `queue.service.ts`, que está cerca de 200 líneas: si las supera, se extraen los avisos a `queue-notifications.ts`.
- **Cobertura:** 90 % por archivo en el frontend y 90 % en el backend. Los tests del backend con Mongo solo corren en el CI (el Athlon no tiene `openssl-1.1`).
- **Verificación:** `npm run typecheck` y CI del backend; `npx eslint`, `ngc`/`tsc` y `npm test` en el frontend; `gh run watch` de CI y del despliegue; consulta de solo lectura de los documentos migrados.
