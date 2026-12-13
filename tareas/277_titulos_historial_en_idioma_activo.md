# Tarea 277: Nombres de los proyectos en el idioma activo

## Propósito

Con la interfaz en castellano, el historial mostraba muchos proyectos con el nombre en catalán, por ejemplo «Preparació de l'entorn professional + Comunicació i Ciències Socials I». Ahora el nombre del proyecto y su lista de módulos salen en el idioma de la interfaz en:

- el historial;
- la vista personal;
- la actividad reciente;
- las invitaciones a colaborar.

## Causa

El nombre de un proyecto (`title`) se fija al crearlo: son los módulos o materias unidos por « + », escritos en el idioma en que se generó. Las listas lo pintaban tal cual, sin mirar el idioma activo. Los nombres en catalán eran de proyectos generados en catalán (`language: catalan`). Los generados en castellano (p. ej. los del 10 y el 11/12/2026) ya tenían el nombre en castellano. Ver también la tarea 275, que corrigió el título *dentro* del documento.

## Diseño

- El nombre guardado no cambia: no hay migración.
- Al pintarlo, si el título es el automático (los módulos unidos por « + », con o sin «Copia de»/«Còpia de» delante), se rehace con los nombres de los módulos en el idioma de la interfaz.
- Los nombres de los módulos en castellano y catalán salen del índice del currículo (`GET /api/curriculum/filter-index`), el mismo que ya usaban los filtros del historial (`CurriculumResolver`). Reconoce los nombres en los dos idiomas y los alias antiguos.
- Un nombre puesto a mano por el docente (renombrar) se respeta tal cual: no se puede traducir.
- Si un módulo no está en el índice, o el índice aún no ha cargado, se muestra el texto guardado.

### Servicio compartido `ProjectNamesService`

El índice y la traducción viven en un servicio raíz (`features/projects/services/project-names.service.ts`):

- `load()` descarga el índice. El historial lo llama al abrirse, para refrescarlo, a través de `HistoryFiltersFacade.loadIndex()`.
- `ensureLoaded()` lo descarga solo si aún no se ha pedido. La vista personal, la actividad reciente y las invitaciones lo llaman al crearse. Si falla, se puede volver a pedir.
- `resolver` es el `CurriculumResolver` con el que los filtros del historial agrupan módulos y RA.
- `localizedModules(project)` y `displayTitle(project)` devuelven los módulos y el nombre en el idioma activo.
- `titleById(id)` busca el proyecto en el historial cargado (`ProjectsFacade.projectsHistory`).

### Notificaciones

Las notificaciones no guardan el nivel del proyecto, que hace falta para identificar sus módulos en el índice. Por eso buscan el proyecto por su id en el historial cargado y usan su nombre traducido. Si no está, se mantiene lo de antes:

- en la actividad reciente, los módulos guardados o el título;
- en las invitaciones, el título de la notificación.

En la actividad reciente se muestra ahora el nombre del proyecto, y no solo sus módulos. Así, un proyecto renombrado aparece con el mismo nombre que en el historial.

## Archivos modificados

| Archivo | Cambio |
|---|---|
| `frontend/src/app/features/projects/services/project-names.service.ts` | Nuevo servicio (ver arriba). |
| `frontend/src/app/features/history/utils/project-display-title.ts` | Nuevo. `projectDisplayTitle()`: decide si el título es el automático y lo rehace con los módulos traducidos (también el prefijo de copia). |
| `frontend/src/app/features/history/utils/curriculum-resolver.ts` | `moduleName(project, text, isCa)`: nombre de un módulo en el idioma pedido. |
| `frontend/src/app/features/history/services/history-filters.facade.ts` | Ya no descarga el índice por su cuenta: usa el resolver del servicio. Pasa el resolver a la búsqueda. |
| `frontend/src/app/features/history/utils/history-filter.ts` | `curriculumTexts()`; la búsqueda acepta el resolver. |
| `frontend/src/app/features/history/components/history-project-card/history-project-card.component.ts` | `getDisplayTitle()` y `modulesLabel()` usan el servicio. |
| `frontend/src/app/features/personal/components/personal-view/personal-view.component.{ts,html}` | `getDisplayTitle()` y el nuevo `modulesLabel()` usan el servicio. |
| `frontend/src/app/features/notifications/components/recent-activity-modal/recent-activity-modal.component.ts` | `displayTitle()` usa primero `titleById()`. |
| `frontend/src/app/features/notifications/components/invitation-list/invitation-list.component.{ts,html}` | Nuevo `projectTitle()`, que usa `titleById()`. |
| Specs | Dos nuevos: `project-names.service.spec.ts` y `project-display-title.spec.ts`. Se han ajustado los de la tarjeta, la fachada, la vista personal, la actividad reciente y las invitaciones. Estos dos últimos usan un mock del servicio, para no lanzar peticiones HTTP. |

### Búsqueda en los dos idiomas

La búsqueda por texto del historial y de la vista personal también encuentra los nombres traducidos. Además de lo guardado (título, módulos, RA y contenido), busca en los nombres de los módulos y RA del proyecto **en castellano y en catalán**, sacados del índice:

- En `history-filter.ts`, el nuevo `curriculumTexts(project, resolver)` da esos nombres. `keywordRank`, `matchesKeywords` y `sortByRelevance` reciben el resolver de forma opcional, y la fachada del historial se lo pasa. Una coincidencia en esos nombres cuenta como coincidencia en los metadatos (relevancia 2).
- En la vista personal, `matchesSearch` también mira `ProjectNamesService.searchTexts(project)`: el nombre mostrado y esos mismos nombres en los dos idiomas.

Así, «peinados» encuentra un proyecto guardado como «Pentinats», sea cual sea el idioma de la interfaz.

## Notas

- Los títulos internos de las notificaciones que manda el backend no cambian.
