# Tarea 272: Textos de «Reintentar proyecto» en el idioma activo

## Propósito

En la tarea 270, al dividir `app.facade.ts`, los textos de `retryProject` se trasladaron tal cual, todavía fijos en castellano, a `ProjectActionsService`. Al reintentar un proyecto con la interfaz en catalán se mostraban «Proyecto en Cola», «Error al Reintentar» y «Error desconocido».

## Cambios

- `features/projects/services/project-actions.service.ts`:
  - `retryProject` toma los títulos y mensajes de `TranslationService.t()`;
  - `serverMessage(err, fallback)` recibe el texto de respaldo traducido en lugar de fijar «Error desconocido».
- `services/translations.es.ts` y `translations.ca.ts`: claves nuevas, y se reutiliza `modalProjectQueued` («Proyecto en Cola» / «Projecte a la Cua»).

  | Clave | Castellano | Catalán |
  |---|---|---|
  | `modalRetryQueuedDesc` | «El proyecto ha sido vuelto a poner en la cola de generación.» | «El projecte s'ha tornat a posar a la cua de generació.» |
  | `modalRetryError` | «Error al Reintentar» | «Error en Reintentar» |
  | `modalUnknownError` | «Error desconocido» | «Error desconegut» |

- `app.facade.spec.ts`: test nuevo con las traducciones catalanas para el éxito y para el error sin mensaje del servidor.

## Decisiones

- Los textos en castellano no cambian, así que los tests anteriores siguen valiendo.
- Cambio pequeño y acotado: va directamente a `main` (AGENTS.md §1).
