# Tarea 282: Gemini 4 Hydrogen y Neon a través de OpenRouter

## Propósito

Ofrecer en el generador y en el taller dos modelos de Google más capaces que DeepSeek V4.1 Flash, el modelo por defecto: **Gemini 4 Hydrogen** y **Gemini 4 Neon**. Se usan a través de OpenRouter, el proveedor principal. El proveedor Gemini directo no cambia: sigue desactivado (`GEMINI_ENABLED`) y con `gemini-3.6-flash`.

Precios de referencia (diciembre de 2026, USD por millón de tokens, entrada/salida):

| Modelo | Entrada | Salida |
|---|---|---|
| DeepSeek V4.1 Flash (por defecto) | ~0,30 (según proveedor) | ~1,20 |
| Gemini 4 Hydrogen | 1,50 | 7,50 |
| Gemini 4 Neon | 3,00 | 15,00 |

Gemini 4 Argon no se añade: Google lo retiró el 15 de diciembre de 2026 y redirige sus llamadas a Carbon (4/20 $).

## Arquitectura y flujo

`backend/src/data/ai-models.ts` es el catálogo único. Al añadir las dos entradas a `OPENROUTER_AVAILABLE_MODELS`:

- `GET /api/ai/models` las ofrece y los selectores del frontend las muestran sin cambios de código.
- `OPENROUTER_MODELS_WITH_REASONING_EFFORT` las incluye, así que `buildOpenRouterPayload` envía `reasoning_effort: "high"`, o `reasoning: { enabled: false }` cuando la llamada pide desactivar el razonamiento.
- `OPENROUTER_MODEL_CASCADE` las incluye detrás de GPT-6 Luna: DeepSeek → GPT-6 Luna → Hydrogen → Neon → gratuitos.

## Archivos modificados

1. `backend/src/data/ai-models.ts`: entradas `google/gemini-4-hydrogen` y `google/gemini-4-neon` con `reasoningEffort: true`.
2. `backend/src/tests/ai-models.test.ts`: test nuevo que comprueba que los dos modelos están en OpenRouter (no en Gemini) y con `reasoning_effort`.
3. `backend/src/tests/ai.service.test.ts`: el test del orden de la cascada incluye los dos modelos.
4. `documentation/configuracion_esfuerzo_razonamiento_ia.md`: tabla de OpenRouter y nota sobre Gemini 4.

## Decisiones técnicas

- **OpenRouter y no la API directa:** lo decidió el usuario. Así no hace falta activar la facturación de Google Cloud ni `GEMINI_ENABLED`.
- **`reasoningEffort: true`:** la ficha de OpenRouter de ambos modelos declara `reasoning` y `reasoning_effort` como parámetros admitidos (AGENTS.md §9). No aclara si el razonamiento se puede desactivar. Si OpenRouter rechazara `reasoning: { enabled: false }`, la cascada pasaría al siguiente modelo y quedaría registrado en `cascadeLog`.
- **Posición en la cascada:** detrás de GPT-6 Luna, para no cambiar el primer respaldo de DeepSeek. Contrapartida: si DeepSeek y Luna fallan, el respaldo pasa por modelos de pago más caros antes que por los gratuitos.

## Verificación

- `cd backend && npm run typecheck`: 0 errores.
- `npx vitest run src/tests/ai-models.test.ts src/tests/ai.service.test.ts`: 28/28.
- `cd backend && npm test` en local: 190 tests en verde. Los 37 archivos que dependen de `mongodb-memory-server` no arrancan en este equipo (sin AVX) y se validan en el CI.
- `cd frontend && npm test`: en verde, con lint, cobertura y comprobación zoneless.
- **Sin prueba real contra OpenRouter:** la clave del `.env` local está caducada (401), y no se autorizó usar la de producción. La primera generación con cada modelo en producción sirve como prueba de humo.
