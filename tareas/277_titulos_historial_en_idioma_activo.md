# Tarea 277: Nombres de los proyectos del historial en el idioma activo

## Propósito

Con la interfaz en castellano, el historial mostraba muchos proyectos con el nombre en catalán, por ejemplo «Preparació de l'entorn professional + Comunicació i Ciències Socials I». Ahora el nombre y la lista de módulos de cada tarjeta salen en el idioma de la interfaz.

## Causa

El nombre de un proyecto (`title`) se fija al crearlo: son los módulos o materias unidos por « + », escritos en el idioma en que se generó. El historial lo pintaba tal cual, sin mirar el idioma activo. Los nombres en catalán eran de proyectos generados en catalán (`language: catalan`). Los generados en castellano (p. ej. los del 10 y el 11/12/2026) ya tenían el nombre en castellano. Ver también la tarea 275, que corrigió el título *dentro* del documento.

## Diseño

- El nombre guardado no cambia: no hay migración.
- Al pintarlo, si el título es el automático (los módulos unidos por « + », con o sin «Copia de»/«Còpia de» delante), se rehace con los nombres de los módulos en el idioma de la interfaz.
- Los nombres de los módulos en castellano y catalán salen del índice del currículo (`GET /api/curriculum/filter-index`), el mismo que ya usaban los filtros del historial (`CurriculumResolver`). Reconoce los nombres en los dos idiomas y los alias antiguos.
- Un nombre puesto a mano por el docente (renombrar) se respeta tal cual: no se puede traducir.
- Si un módulo no está en el índice, o el índice aún no ha cargado, se muestra el texto guardado.

## Archivos modificados

| Archivo | Cambio |
|---|---|
| `frontend/src/app/features/history/utils/project-display-title.ts` | Nuevo. `projectDisplayTitle()`: decide si el título es el automático y lo rehace con los módulos traducidos (también el prefijo de copia). |
| `frontend/src/app/features/history/utils/curriculum-resolver.ts` | `moduleName(project, text, isCa)`: nombre de un módulo en el idioma pedido. |
| `frontend/src/app/features/history/services/history-filters.facade.ts` | `localizedModules(project)` y `displayTitle(project)`, con el idioma de `LayoutService`. |
| `frontend/src/app/features/history/components/history-project-card/history-project-card.component.ts` | `getDisplayTitle()` y `modulesLabel()` usan la fachada. |
| Specs | `project-display-title.spec.ts` (nuevo), `history-filters.facade.spec.ts` y el de la tarjeta. |

## Notas

- Solo afecta al historial. La vista personal y las notificaciones siguen mostrando el nombre guardado.
- La búsqueda por texto del historial sigue buscando en el nombre guardado y en los módulos en el idioma original.
