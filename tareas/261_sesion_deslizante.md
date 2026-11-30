# Tarea 261: Sesión deslizante y cierre de sesión al caducar el token

## Propósito

Tras un tiempo sin usar la aplicación, esta dejaba de mostrar datos y había que salir y volver a iniciar sesión a mano. Causas:

- El JWT caducaba a los 7 días y nunca se renovaba.
- El backend respondía **400** ante un token caducado o inválido, y el interceptor del frontend no trataba ningún error.
- `AuthFacade.isAuthenticated()` y la carga inicial solo comprobaban que existiera `pai_token`, no su caducidad, así que la app se mostraba como si hubiera sesión mientras todas las peticiones fallaban.

Objetivo: que quien usa la aplicación con regularidad no tenga que volver a iniciar sesión (sesión deslizante), y que, si la sesión caduca de verdad, la app vuelva al login con un aviso en vez de quedarse vacía.

## Arquitectura y flujo

**Backend**

- `authMiddleware` verifica el token. Si es inválido o ha caducado responde **401** («Sesión caducada o token inválido»).
- Si el token es válido y se emitió hace más de un día (`iat`), se emite un token nuevo de 7 días con los datos **actuales** del usuario en Mongo y se devuelve en la cabecera `X-Refreshed-Token`. `req.user` pasa a ser la carga útil renovada.
  - Si el usuario ya no existe: 401.
  - Si Mongo falla: se sigue con el token actual, sin renovar.
- La cabecera se expone en CORS (`exposedHeaders`), aunque en producción el frontend y la API comparten origen.
- El login usa el mismo `signSessionToken` que la renovación.
- Los tokens internos del servidor MCP (5 minutos de vida) nunca alcanzan el umbral de renovación.

**Frontend**

- `authInterceptor`:
  - añade el token, como antes;
  - en las respuestas con `X-Refreshed-Token`, llama a `AuthFacade.storeRefreshedToken()`;
  - ante un **401** de una petición que llevaba token (salvo `/api/auth/*`), llama a `AuthFacade.expireSession()`.
- `AuthFacade`:
  - al arrancar, si el token guardado ha caducado (lee `exp` del JWT), borra la sesión y deja pendiente el aviso;
  - `isAuthenticated()` también comprueba la caducidad;
  - `expireSession()` cierra la sesión: `currentUser` pasa a `null` y `app.html` muestra el login;
  - `consumeSessionExpired()` devuelve el aviso una sola vez.
- `AuthFormComponent` muestra «Tu sesión ha caducado. Vuelve a iniciar sesión.» cuando corresponde.

Resultado: la sesión solo caduca tras **7 días sin ninguna petición autenticada**.

## Archivos modificados

1. `backend/src/middlewares/session-token.ts` (nuevo): `JWT_SECRET`, `SESSION_TTL`, umbral de renovación, `signSessionToken`, `needsRefresh` y `refreshSessionToken`.
2. `backend/src/middlewares/auth.middleware.ts`: 401 para tokens inválidos o caducados, renovación deslizante (`slideSession`) y middleware asíncrono. Reexporta `JWT_SECRET` para los imports existentes.
3. `backend/src/controllers/auth.controller.ts`: el login usa `signSessionToken`.
4. `backend/src/server.ts`: `cors({ exposedHeaders: [REFRESHED_TOKEN_HEADER] })`.
5. `backend/src/tests/session.test.ts` (nuevo) y `backend/src/tests/auth.test.ts`: tests de renovación, caducidad, usuario borrado, fallo de Mongo y CORS. El token inválido pasa a esperar 401.
6. `frontend/src/app/features/auth/services/session-token.ts` (nuevo): lectura de `exp` del JWT (`tokenExpiresAt`, `isTokenExpired`).
7. `frontend/src/app/features/auth/services/auth.facade.ts`: caducidad al arrancar, `storeRefreshedToken`, `expireSession` y `consumeSessionExpired`.
8. `frontend/src/app/auth.interceptor.ts`: guarda el token renovado y cierra la sesión ante un 401.
9. `frontend/src/app/features/auth/components/auth-form/auth-form.component.ts`: aviso de sesión caducada.
10. Specs: `auth.interceptor.spec.ts` (nuevo), `session-token.spec.ts` (nuevo), `auth.facade.spec.ts`, `auth-form.component.spec.ts` y `app.spec.ts` (mock con `consumeSessionExpired`).

## Decisiones técnicas

- **Renovación por cabecera en lugar de un endpoint `/auth/refresh`.** Cualquier petición normal renueva la sesión sin código adicional en los servicios ni temporizadores. Se renueva como mucho una vez al día por usuario, así que la consulta a Mongo no añade coste apreciable.
- **Token renovado con datos de Mongo, no copiando la carga útil anterior.** Con una sesión que puede durar indefinidamente, copiar el rol o `canUseAi` de un token antiguo perpetuaría permisos retirados. Así, un usuario aprobado, degradado o sin IA ve el cambio en menos de un día sin tener que volver a entrar.
- **401 en lugar de 400** para el token inválido: es el código semántico correcto y lo que el interceptor usa para distinguir una sesión rechazada de los errores de validación.
- **El frontend no verifica la firma**: solo lee `exp` para no enseñar la app con un token ya caducado. Un token ilegible no se da por caducado y lo decide el backend.
- Las conexiones que no pasan por `HttpClient` (EventSource y `fetch` en `pai.service`, `collaboration.service` y `telemetry.service`) siguen leyendo `pai_token` de `localStorage`, que las peticiones `HttpClient` mantienen renovado.
- El texto del aviso va en castellano fijo, igual que el resto del formulario de login, que aún no usa el servicio de traducciones.

## Verificación

- `cd backend && npm run typecheck`: 0 errores.
- `cd backend && npm test`: 47 archivos y 598 tests en verde, con los umbrales de cobertura cumplidos.
- `cd frontend`: `npx eslint` sobre los archivos tocados, `npx ngc -p tsconfig.app.json --noEmit` y `npx tsc -p tsconfig.spec.json --noEmit`, sin errores.
- `cd frontend && npm test`: 139 archivos, 1249 tests en verde y 1 omitido. «All coverage thresholds met» y `check-zoneless` superado.
  - Una primera ejecución en paralelo con la suite del backend dio timeouts intermitentes en specs ajenos. Lanzada sola, pasa entera.
- Revisión manual en el navegador: no realizada. El flujo queda cubierto por los tests unitarios y de integración.

## Corrección: la pantalla no reflejaba los permisos renovados

**Problema.** El token renovado ya llevaba el rol y el permiso de IA actuales, y el backend los aplicaba. En cambio, el frontend solo sustituía `pai_token`. `currentUser`, de donde la interfaz decide qué mostrar (menú de administración, botones de IA, etc.), seguía saliendo de `pai_user`, que solo se escribía al iniciar sesión. La pantalla mostraba los permisos antiguos hasta volver a entrar.

**Solución.**

- `session-token.ts` añade:
  - `readTokenPayload`: decodifica en UTF-8, para nombres con tildes o «ç»;
  - `tokenUser`: obtiene el `User` del token con el mismo criterio que el login (`canUseAi !== false`).
- `AuthFacade.storeRefreshedToken()` sustituye `currentUser` y `pai_user` cuando el usuario del token difiere del actual en `_id`, nombre, correo, rol o permiso de IA.
  - Si no cambia nada, no se toca el signal. Así se evitan recargas innecesarias, porque `ProjectsFacade` recarga historial, directorio y catálogo de modelos cada vez que cambia `currentUser`.

**Alcance.** El cambio se ve en cuanto llega un token renovado, es decir, en la primera petición tras cumplir el token un día de antigüedad (`SESSION_REFRESH_AFTER_SECONDS`). Hasta entonces, tanto la pantalla como el backend usan los permisos del token anterior.

**Archivos:** `frontend/src/app/features/auth/services/session-token.ts`, `auth.facade.ts` y sus specs.

**Verificación:** lint y typecheck sin errores. `cd frontend && npm test`: 139 archivos, 1249 tests en verde y 1 omitido. Cobertura cumplida y `check-zoneless` superado.
