# Tarea 270: División de `app.facade.ts`

## Propósito

`frontend/src/app/app.facade.ts` tenía 355 líneas, muy por encima del límite de unas 200 de AGENTS.md §4. Reunía responsabilidades distintas:

- el estado de los modales;
- los efectos de sesión;
- los avisos de generación;
- la petición de generación;
- las acciones sobre proyectos.

Objetivo: dejarla por debajo de 200 líneas sin cambiar su comportamiento ni su API pública, que usan `app.html`, una decena de componentes y servicios, y sus mocks en los specs.

## Arquitectura

`AppFacade` (118 líneas) solo compone servicios y delega en ellos. Las signals públicas (`errorTitle`, `infoMessage`, `showDuplicateModal`, `queueToastMessage`…) son **las mismas instancias** que las del servicio que las posee, así que leerlas o escribirlas desde la fachada sigue funcionando igual.

| Servicio | Archivo | Responsabilidad |
|---|---|---|
| `AppDialogsService` | `services/app-dialogs.service.ts` | Modales de error, información y confirmación, y el toast. Helpers `showError`, `showInfo`, `confirm`, `resetInfo` y `showToast`. |
| `AppSessionService` | `services/app-session.service.ts` | Efectos de sesión: carga de currículo, niveles e historial; CE de la ESO/PDC por curso; telemetría y pantalla actual. |
| `GenerationNoticesService` | `features/notifications/services/generation-notices.service.ts` | Avisos de proyecto generado, error e invitación. Refresco del historial al cambiar estados. `forgetCompleted()` para borrados y reintentos. |
| `GenerationRequestService` | `features/generator/services/generation-request.service.ts` | Validación de la selección, aviso de duplicados y puesta en cola. |
| `ProjectActionsService` | `features/projects/services/project-actions.service.ts` | Abrir (también el proyecto que pide la URL), abrir en ventana nueva, borrar, copiar y reintentar. |

`AppSessionService` y `GenerationNoticesService` solo registran efectos. La fachada los inyecta en su constructor para instanciarlos con ella, como antes.

## Decisiones

- **API pública intacta:** ningún consumidor ni mock cambia. El único ajuste de spec es en `app.facade.spec.ts`: un test espiaba `facade.showToast`, que ya no se llama internamente, y ahora comprueba la signal del toast.
- Los specs de la fachada siguen cubriendo los servicios nuevos de extremo a extremo, porque TestBed los crea reales sobre los mocks de sus dependencias. `AppDialogsService` tiene además su spec, para la cobertura del 90 % por archivo.
- Los textos fijos en castellano de `retryProject` («Proyecto en Cola», «Error al Reintentar») se han trasladado tal cual. Traducirlos queda fuera de esta tarea.

## Archivos

- Nuevos:
  - `services/app-dialogs.service.ts` y su spec;
  - `services/app-session.service.ts`;
  - `features/notifications/services/generation-notices.service.ts`;
  - `features/generator/services/generation-request.service.ts`;
  - `features/projects/services/project-actions.service.ts`.
- Modificados: `app.facade.ts` y `app.facade.spec.ts`.
