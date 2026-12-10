# Tarea 268: Aviso de clave de API no válida en las notificaciones

## Propósito

El 10-12-2026, OpenRouter rechazó todas las peticiones con `401 User not found`. El usuario solo vio un error técnico («Fallaron todos los proveedores de IA. Último error: Error en OpenRouter (401): {…}»), o nada si el proyecto se quedaba atascado (tarea 267). Cuando un proveedor rechaza la clave, la notificación debe decirlo claramente para que se avise al administrador.

## Arquitectura y flujo

- **`backend/src/services/ai-key-error.ts`** (nuevo):
  - `isInvalidApiKeyError()`: detecta un error marcado, un HTTP 401, o mensajes de clave inválida o ausente (`API_KEY_INVALID`, `API key not valid`, `… no está configurada`, `User not found`).
  - `markInvalidApiKey()`: marca el error con `invalidApiKey: 'gemini' | 'openrouter'`.
  - `allProvidersFailedMessage()`: compone el mensaje final.
- **`ai.service.ts`**:
  - Un 401 de OpenRouter y una clave ausente quedan marcados.
  - Las cascadas de modelos de Gemini y OpenRouter **se cortan** ante una clave inválida, porque todos los modelos del proveedor fallarían igual. Antes se recorrían los 8 modelos.
  - `generateAiContentWithFallback` anota qué proveedores han rechazado la clave. Si fallan todos, el mensaje es: «Fallaron todos los proveedores de IA. La clave de API de OpenRouter no es válida o ha caducado. Avisa al administrador para que la renueve.»
- El mensaje llega sin más cambios a `project.errorDetail`, al evento SSE `PROJECT_ERROR` y a la notificación «Error de Generación». La traducción y la revisión también lo reciben como `error.message`.

## Decisiones

- **El 403 no cuenta como clave inválida:** en OpenRouter indica que la moderación ha bloqueado la petición.
- Si un proveedor rechaza la clave pero el otro responde, la generación sigue con este y no se avisa: el `cascadeLog` lo deja registrado para el panel de administración.

## Archivos

- `backend/src/services/ai-key-error.ts` y `backend/src/tests/ai-key-error.test.ts` (nuevos).
- `backend/src/services/ai.service.ts`.
- `backend/src/tests/ai.service.test.ts`: la cascada se corta con un 401, y el error final explica la clave.
- `documentation/configuracion_esfuerzo_razonamiento_ia.md`.
