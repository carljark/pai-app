# Tarea 264: Confirmación al eliminar usuarios y aviso de cuenta eliminada

## Propósito

En la prueba de la tarea 263 aparecieron dos problemas:

1. En el panel de administración, «Eliminar» borraba la cuenta al primer clic, sin pedir confirmación. La acción no se puede deshacer.
2. A un usuario al que se le borraba la cuenta con la sesión abierta, el login le decía «Tu sesión ha caducado», que no era el motivo real.

## Arquitectura y flujo

- **Confirmación.** `AdminDashboardComponent.deleteUser(user)` ya no borra directamente: abre el modal de confirmación global de `AppFacade` (el mismo de borrar proyectos y archivos). El modal muestra el nombre y el correo del usuario. Solo `confirmDeleteUser` llama a `AdminFacade.deleteUser`. Si el backend rechaza el borrado, por ejemplo cuando un administrador intenta borrar su propia cuenta, se muestra su mensaje en el modal de error.
- **Aviso de cuenta eliminada.**
  1. `authMiddleware` responde al token de una cuenta que ya no existe con `401 { code: 'ACCOUNT_DELETED' }` (`ACCOUNT_DELETED_CODE`).
  2. El interceptor traduce ese código al motivo `'deleted'`; cualquier otro 401 sigue siendo `'expired'`.
  3. `AuthFacade.expireSession(reason)` guarda el motivo y `consumeSessionEnd()` lo devuelve una sola vez (sustituye a `consumeSessionExpired()`).
  4. El formulario de login muestra `authAccountDeleted` o `authSessionExpired`.

  Con el aviso SSE de la tarea 263, la pestaña del usuario borrado vuelve al login con el mensaje correcto al momento.

## Archivos modificados

1. `backend/src/middlewares/auth.middleware.ts`: código `ACCOUNT_DELETED` en el 401 de cuenta inexistente.
2. `backend/src/tests/session.test.ts`: comprueba el código y que un token caducado no lo lleva.
3. `frontend/src/app/auth.interceptor.ts`: calcula el motivo del cierre a partir del 401.
4. `frontend/src/app/features/auth/services/auth.facade.ts`: `SessionEndReason`, `expireSession(reason)` y `consumeSessionEnd()`.
5. `frontend/src/app/features/auth/components/auth-form/auth-form.component.ts`: mensaje `authAccountDeleted`.
6. `frontend/src/app/features/admin/components/admin-dashboard/admin-dashboard.component.{ts,html}`: confirmación antes de borrar y modal de error.
7. `frontend/src/app/services/translations.{es,ca}.ts`: `adminDeleteUserTitle`, `adminDeleteUserConfirm`, `adminDeleteUserError` y `authAccountDeleted`.
8. Specs de `auth.interceptor`, `auth.facade`, `auth-form`, `admin-dashboard` y `app`.

## Decisiones técnicas

- **Modal global existente** en lugar de `window.confirm` o un modal nuevo: mantiene el aspecto del resto de borrados y no añade componentes.
- **Código en el cuerpo del 401** y no un estado HTTP distinto: el 401 sigue cerrando la sesión igual, y el código solo cambia el texto del aviso.
- Los textos nuevos van en ES/CA aunque el resto del panel de administración sigue en castellano fijo; traducirlo entero queda fuera de esta tarea.
- El borrado de usuario no elimina sus proyectos (como antes), por eso el mensaje solo habla de la cuenta y el acceso.

## Verificación

- `cd backend && npm run typecheck`: 0 errores. `npm test`: 47 archivos, 603 tests en verde.
- `cd frontend`: `npx eslint` sobre los archivos tocados, `npx ngc -p tsconfig.app.json --noEmit` y `npx tsc -p tsconfig.spec.json --noEmit`, sin errores. `npm test`: 139 archivos, 1256 tests en verde y 1 omitido. Cobertura cumplida y `check-zoneless` superado.
- Prueba manual en Chrome, en local, con dos cuentas de prueba (administrador en `localhost:4200`, docente en `127.0.0.1:4200`):
  - «Eliminar» abre la confirmación con nombre y correo; «Cancelar» no borra nada.
  - Borrar la propia cuenta de administrador muestra «No puedes eliminar tu propia cuenta de administrador».
  - Al confirmar el borrado del docente, su pestaña vuelve sola al login con «Tu cuenta se ha eliminado…», también en catalán.
  - Al terminar se borraron las cuentas de prueba de la base local.
