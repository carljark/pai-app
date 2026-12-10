# Tarea 269: Notificaciones de generación en el idioma activo

## Propósito

Los avisos de generación salían siempre en castellano, aunque la interfaz estuviera en catalán. Afectaba a tres sitios:

- el modal de error («Error en la Generación» y el detalle técnico del backend);
- el modal de proyecto generado;
- la actividad reciente: el detalle del error, los títulos fijos («Generando Proyecto»…) y «Múltiples RA/CE».

Tras la tarea 268, el aviso de clave de API no válida también debe salir en el idioma del usuario.

## Arquitectura y flujo

- **Textos:** `features/notifications/i18n/notifications.{es,ca}.ts` (`NOTIFICATIONS_ES`, `NOTIFICATIONS_CA`), integrados en `TRANSLATIONS_ES` y `TRANSLATIONS_CA` igual que los del panel de administración (tarea 265). `NOTIFICATIONS_CA` tiene el tipo `typeof NOTIFICATIONS_ES`, y un test comprueba que ambos tienen las mismas claves.
- **`features/notifications/utils/notification-text.ts`:**
  - `translateErrorDetail()` reconoce los mensajes conocidos del backend y los traduce:
    - el prefijo «Error al generar el proyecto:»;
    - «La clave de API de X no es válida…»;
    - «Fallaron todos los proveedores de IA. Último error: …»;
    - «Timeout en X».

    Un error técnico desconocido se muestra tal cual.
  - `generationErrorMessage()` y `completedMessage()`: textos de los modales. La hora de inicio va con el locale `es-ES` o `ca-ES`.
  - `translateNotificationTitle()`: títulos fijos que pone el backend. Los títulos de proyecto no cambian.
- **Uso:**
  - `app.facade.ts`: modales de error y de proyecto generado.
  - `recent-activity-modal`: `displayTitle()` y `getErrorMessage()`. Se evalúan en la plantilla con `trans.t()`, así que cambian al momento al cambiar de idioma.

## Decisiones

- **Se traduce en el frontend, sin cambios en el backend.** El backend sigue guardando los mensajes en castellano y el frontend los reconoce al mostrarlos. Así cambian de idioma también las notificaciones ya guardadas y los cambios en caliente, sin migración ni campos nuevos. El coste es que los textos del backend y los patrones de `notification-text.ts` deben mantenerse sincronizados (hay tests de ambos lados).
- Los modales fijan el texto al abrirse: si el usuario cambia de idioma con el modal abierto, el texto no cambia hasta el siguiente aviso.
- `app.facade.ts` ya superaba las 200 líneas. La lógica nueva va en el helper, y la fachada solo gana el import.

## Archivos

- Nuevos:
  - `frontend/src/app/features/notifications/i18n/notifications.es.ts` y `notifications.ca.ts`;
  - `frontend/src/app/features/notifications/utils/notification-text.ts` y su spec.
- Modificados:
  - `frontend/src/app/services/translations.{es,ca}.ts`;
  - `frontend/src/app/app.facade.ts` y su spec;
  - `recent-activity-modal` (`.ts`, `.html` y spec, con una prueba en catalán);
  - `notifications-badge.component.spec.ts`.
