# Tarea 265: Panel de administración en castellano y catalán

## Propósito

El panel de administración era la única parte de la interfaz con todos los textos fijos en castellano. Al cambiar el idioma a catalán, el resto de la aplicación cambiaba y el panel no. Además, `admin-dashboard.component.html` tenía 806 líneas, con estilos en línea y colores fijos fuera de la paleta, lo que incumplía AGENTS.md §4 y §5. Objetivo: traducir todo el panel y, al reescribirlo, dividirlo en componentes con estilos BEM.

## Arquitectura y flujo

- **Textos.** Los del panel van en `features/admin/i18n/admin.{es,ca}.ts` (`ADMIN_ES`, `ADMIN_CA`). Se integran con `...ADMIN_ES` / `...ADMIN_CA` en `TRANSLATIONS_ES` / `TRANSLATIONS_CA`, así que se usan con el `t()` habitual de `TranslationService` y cambian al momento con el idioma.
  - `ADMIN_CA` tiene el tipo `typeof ADMIN_ES`, de modo que el compilador exige las mismas claves; un test lo comprueba también.
  - Los textos con valores usan marcadores (`{n}`, `{done}`…) que rellena `fill()` (`i18n/fill.ts`).
- **Componentes.** `AdminDashboardComponent` solo reúne las secciones, y cada una carga sus propios datos al crearse:
  - `app-admin-settings`: configuración del centro;
  - `app-projects-transfer` y `app-export-selection`: exportar e importar proyectos;
  - `app-admin-solicitudes`: solicitudes de centros;
  - `app-admin-users`: usuarios, roles, IA y borrado con confirmación;
  - `app-admin-analytics`: métricas de uso;
  - `app-admin-feedback`: buzón de sugerencias;
  - `app-admin-logs`: registro de actividad.
- **Estilos.** Cada componente tiene su bloque BEM y usa las variables de `_variables.scss`. Las piezas comunes (tarjeta de sección, cabecera, lista, etiqueta) son mixins de `components/_admin-panel.scss`. Los botones usan `btn-primary`, `btn-secondary` y `btn-danger`.
- **Errores traducibles.**
  - `parseTransferFile` devuelve `{ key, value? }` en lugar de un texto en castellano.
  - `ProjectsTransferComponent` y `AdminSolicitudesComponent` guardan la clave del error y la traducen al mostrarla, así que el mensaje cambia de idioma aunque ya esté en pantalla.
- **Datos traducidos.**
  - Roles: `adminRoles`.
  - Estados del buzón: `adminFeedbackStatuses`.
  - Estados de solicitudes y ciclos: se reutilizan `solEstados` y `solEstadosCiclo`.
  - Estado de los proyectos exportables: `statusDraft` y `statusPublished`.
  - Nombre del ciclo (`nombre_ca`) y nivel del proyecto: en el idioma activo.

## Archivos modificados

1. `frontend/src/app/features/admin/i18n/admin.es.ts`, `admin.ca.ts`, `fill.ts` y `fill.spec.ts` (nuevos).
2. `frontend/src/app/services/translations.{es,ca}.ts`: integran los textos del panel. Las claves `adminDeleteUser*` de la tarea 264 pasan al archivo del panel.
3. `frontend/src/app/features/admin/components/_admin-panel.scss` (nuevo): mixins comunes.
4. `admin-settings`, `admin-users`, `admin-analytics`, `admin-feedback` y `admin-logs` (nuevos): `.ts`, `.html`, `.scss` y spec de cada uno.
5. `admin-dashboard.component.{ts,html,spec.ts}`: se queda en la composición de secciones (7 líneas de plantilla).
6. `admin-solicitudes`, `projects-transfer` y `export-selection` (`.ts`, `.html`, spec): textos traducidos y pruebas en catalán.
7. `frontend/src/app/features/admin/services/projects-transfer.service.{ts,spec.ts}`: errores de lectura como claves.

## Decisiones técnicas

- **Archivo de textos propio** en lugar de añadir unas 130 claves a `translations.*.ts` (ya de 466 líneas). Integrarlos con el operador de propagación mantiene un único `t()` y no hace falta ningún servicio nuevo.
- **División del componente:** era obligatoria al tocar la plantilla (AGENTS.md §4). Cada sección carga sus datos, así que el panel no necesita estado propio.
- **Paleta corporativa:** los colores fijos (#e74c3c, #3498db…) se sustituyen por las variables de la paleta pastel. El aspecto cambia algo, pero es coherente con el resto de la aplicación (AGENTS.md §5).
- Se elimina `saveSuccess` de la configuración del centro: se activaba al guardar, pero ninguna plantilla lo mostraba.
- Los nombres de acción del registro (`GENERATE_PROJECT`…), los modelos y los mensajes de error que envía el backend se muestran tal cual: son datos técnicos, no textos de la interfaz.
- Los specs que cambian a catalán borran `pai_lang` en `beforeEach` y en `afterEach`, porque `LayoutService` guarda el idioma en `localStorage`. En la primera ejecución del CI, que reparte los archivos de test entre menos workers que en local, el catalán pasó a otros archivos y rompió 5 tests ajenos al panel; el `afterEach` lo evita.

## Verificación

- `cd frontend`: `npx eslint` sobre `features/admin` y los archivos de traducción, `npx ngc -p tsconfig.app.json --noEmit` y `npx tsc -p tsconfig.spec.json --noEmit`, sin errores. `npm test`: 145 archivos, 1269 tests en verde y 1 omitido. Cobertura cumplida (90 % por archivo) y `check-zoneless` superado.
- `cd backend && npm test`: 47 archivos, 603 tests en verde (sin cambios en el backend).
- Revisión visual en Chrome, en local, con un administrador de prueba: todas las secciones en castellano y, tras cambiar a catalán, todos los textos del panel en catalán. Después se borró el usuario de prueba de la base local.
- Pendiente fuera de esta tarea: las fechas siguen en formato de EE. UU. (`11/30/26, 5:43 PM`), porque la aplicación no configura el locale de Angular. Ya pasaba antes y afecta a toda la aplicación, no solo al panel.
