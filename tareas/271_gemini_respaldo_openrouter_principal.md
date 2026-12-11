# Tarea 271: Gemini como respaldo, con OpenRouter como proveedor principal

## Propósito

La clave de Gemini funciona (comprobado el 11-12-2026 con una generación real en `gemini-3.6-flash`), pero estaba desactivado (`GEMINI_ENABLED=false`) por la cuota gratuita de 20 peticiones al día. Se activa como **respaldo**: si falla toda la cascada de OpenRouter, como el `401 User not found` pasajero del 10-12-2026, la generación pasa a Gemini en lugar de fallar.

Activarlo sin más no bastaba: el código trataba a Gemini como proveedor por defecto en cuanto estaba activado. Este se aplicaba:

- en `resolveProvider`;
- en `generateAiContentWithFallback`;
- en el modelo `Project`;
- en la cola;
- en la selección del frontend.

Con Gemini activado, todas las generaciones habrían ido primero a Gemini y agotado su cuota.

## Cambios

### Backend

| Archivo | Cambio |
|---|---|
| `data/ai-models.ts` | `resolveProvider()` devuelve `gemini` solo si se pide expresamente y está activado. En otro caso, `openrouter`. `AI_PROVIDER_CATALOG` pone OpenRouter primero. |
| `services/ai.service.ts` | `generateAiContentWithFallback` usa `openrouter` como proveedor por defecto. |
| `models/Project.ts` | `aiProvider` tiene `openrouter` por defecto. |
| `services/queue.service.ts` | El proveedor del proyecto pasa por `resolveProvider()`. El registro de la generación usa `openrouter` por defecto. |

### Frontend

| Archivo | Cambio |
|---|---|
| `projects.facade.ts` | `selectedAi` empieza en `openrouter`. |
| `project.model.ts` | `AI_PROVIDER_OPTIONS` pone OpenRouter primero. |
| `generator-view`, `taller-view` | El selector de proveedor muestra OpenRouter primero. |
| `translations.es/ca.ts` | «Primario/Primari» pasa a ser OpenRouter, y «Secundario/Secundari», Gemini. |
| `admin-logs.component.ts` | La etiqueta del proveedor en el registro de actividad sigue el mismo criterio. |

### Tests

- `ai.service.test.ts`:
  - el catálogo con Gemini activado es `['openrouter', 'gemini']`;
  - `resolveProvider(undefined)` es `openrouter`;
  - test nuevo: sin proveedor y con Gemini activado, responde OpenRouter sin respaldo.
- `queue.service.test.ts`: un proyecto sin `aiProvider` se genera con OpenRouter.
- Specs del frontend: `projects.facade.spec.ts` (carga útil con OpenRouter y su modelo por defecto) y `admin-logs.component.spec.ts` (etiquetas).

## Despliegue

Tras integrar en `main` se activa `GEMINI_ENABLED=true` en el `.env` del EC2 y se recrea el backend con `docker compose -f docker-compose.prod.yml up -d`. Es un cambio de configuración, sin migración, autorizado por el usuario.

## Decisiones

- **Respaldo, no reparto:** Gemini solo entra si fallan todos los modelos de la cascada de OpenRouter. Así la cuota gratuita alcanza.
- **Los datos guardados no se migran.** Los proyectos antiguos con `aiProvider: 'gemini'` conservan el valor. Solo afectaría si se reencolan sin indicar proveedor, y la interfaz siempre envía el proveedor seleccionado.
- **Se respeta la elección explícita:** quien elija Gemini en el selector sigue generando con Gemini primero y OpenRouter de respaldo.
