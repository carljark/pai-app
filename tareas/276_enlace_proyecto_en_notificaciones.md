# Tarea 276: Abrir el proyecto generado desde el modal de notificaciones

## Propósito

En el modal de actividad reciente (notificaciones), un proyecto que terminaba de generarse no se podía abrir desde ahí: había que cerrar el modal e ir al historial. Ahora el título de cada proyecto terminado es un enlace que lo abre directamente en el taller.

## Comportamiento

- Solo enlazan los elementos con estado `publicado` o `borrador` que tienen proyecto (`projectId` en las notificaciones, `_id` en los proyectos del historial que se muestran como respaldo). Los que están en cola, generándose o con error siguen como texto.
- El enlace es un `<a href="?view=taller&project=<id>">` real:
  - **Clic normal:** cierra el modal y abre el proyecto sin recargar (`LayoutService.switchView('taller', id)` + `requestedProject`). Es el mismo mecanismo que ya usaban las invitaciones.
  - **Ctrl/Cmd/Mayús + clic o botón central:** no se intercepta y el navegador lo abre en otra pestaña o ventana.
- `requestedProject` lo consume `ProjectActionsService`, que espera a que el proyecto esté en el historial. Por eso también funciona si el historial se recarga justo al terminar la generación.

## Archivos

| Archivo | Cambio |
|---|---|
| `frontend/src/app/features/notifications/models/notification.model.ts` | `ActivityItem` declara `projectId`. |
| `frontend/src/app/features/notifications/components/recent-activity-modal/recent-activity-modal.component.ts` | `projectIdOf`, `projectHref` y `openProject`. Nueva hoja de estilos. |
| `.../recent-activity-modal.component.html` | El título del proyecto terminado se pinta como enlace. |
| `.../recent-activity-modal.component.scss` | Nuevo: `.recent-activity-modal__project-link` (BEM, paleta corporativa). |
| `.../recent-activity-modal.component.spec.ts` | Tests: qué elementos enlazan, clic normal y clics con modificadores. |
