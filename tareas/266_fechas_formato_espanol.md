# Tarea 266: Fechas en formato español según el idioma activo

## Propósito

La aplicación no configuraba el locale de Angular, así que el pipe `date` usaba el de Estados Unidos: `11/30/26, 5:43 PM`, meses en inglés y hora de 12 horas. Objetivo: fechas día/mes/año y hora de 24 horas. Además, los nombres de mes van en castellano o catalán según el idioma de la interfaz.

## Arquitectura y flujo

- **Pipe `localDate`** (`app/pipes/local-date.pipe.ts`). Sustituye a `date` en todas las plantillas (17 componentes). Llama a `formatDate` con el locale `es` o `ca` según `LayoutService.language()`.
  - Es impuro: un pipe puro no se recalcula cuando cambia el signal del idioma, porque sus argumentos no cambian. Con él, las fechas cambian al momento al alternar entre castellano y catalán.
  - Acepta los mismos formatos que `date` (`'short'`, `'shortTime'`, `'dd/MM/yyyy'`…) y devuelve `null` sin valor.
- **Datos de locale.** El mismo archivo registra los de `es` y `ca` (`registerLocaleData`).
- **`LOCALE_ID` = `es`** en `app.config.ts`, para cualquier pipe o formato de Angular que no pase por `localDate`.
- **Hora de las notificaciones.** `notification.mapper.ts` formateaba la hora con el locale del navegador (`toLocaleTimeString([])`); ahora usa `es-ES`, igual que el texto en castellano que la rodea.
- `project-change-log` ya formateaba con `es-ES` o `ca-ES` según el idioma, así que no cambia.

Ejemplos:

| Formato | Antes | Ahora (ES) | Ahora (CA) |
|---|---|---|---|
| `short` | `11/30/26, 5:43 PM` | `30/11/26, 17:43` | `30/11/26 17:43` |
| `shortTime` | `5:43 PM` | `17:43` | `17:43` |
| `d MMM yyyy` | `30 Nov 2026` | `30 nov 2026` | `30 de nov. 2026` |

## Archivos modificados

1. `frontend/src/app/pipes/local-date.pipe.ts` y su spec (nuevos).
2. `frontend/src/app/app.config.ts`: `LOCALE_ID`.
3. Plantillas y componentes que usaban `date` (`| date` → `| localDate`, y `LocalDatePipe` en `imports`):
   - `history-project-card`, `feedback-view`, `curriculum-selector`, `home-dashboard`;
   - `ai-connection`, `connected-apps`, `personal-view`, `mis-solicitudes`, `taller-view`;
   - `recent-activity-modal`, `duplicate-projects-modal`;
   - en el panel de administración: `admin-feedback`, `admin-users`, `admin-logs`, `admin-solicitudes`, `export-selection` y `admin-analytics`.
4. `frontend/src/app/features/notifications/mappers/notification.mapper.ts`: hora con `es-ES`.

## Decisiones técnicas

- **Pipe propio en lugar de solo `LOCALE_ID`.** `LOCALE_ID` es fijo durante toda la ejecución: con `es` habría puesto los meses en castellano también con la interfaz en catalán.
- **Pipe impuro:** el coste es una llamada a `formatDate` por fecha visible en cada detección de cambios. Las listas son cortas y la app es zoneless, así que es despreciable.
- Los datos de locale de Angular para `es` y `ca` añaden unos pocos KB al bundle.

## Verificación

- `cd frontend`: `npx eslint` sobre los archivos tocados y `npx ngc -p tsconfig.app.json --noEmit`, sin errores. `npm test`: 146 archivos, 1272 tests en verde y 1 omitido. Cobertura cumplida y `check-zoneless` superado. El spec del pipe comprueba los formatos en castellano y catalán.
- `cd backend && npm test`: 47 archivos, 603 tests en verde (sin cambios en el backend).
- Revisión en Chrome, en local, con un administrador de prueba. En el panel de administración, «Registrado el: 30/11/26» y «Última actividad 30/11/26, 18:41». Al cambiar a catalán desde el menú, sin recargar, las fechas pasan al momento a «30/11/26 18:41». Después se borró el usuario de prueba de la base local.
