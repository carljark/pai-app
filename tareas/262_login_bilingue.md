# Tarea 262: Formulario de login en castellano y catalán

## Propósito

El formulario de inicio de sesión y registro tenía todos los textos fijos en castellano, aunque las claves `auth*` ya existían en `translations.es.ts` y `translations.ca.ts` sin usarse. Además, los mensajes de error mostraban el texto en castellano que devuelve el backend, y el aviso de sesión caducada de la tarea 261 también estaba fijo en castellano. Objetivo: paridad ES/CA completa en la pantalla de acceso y posibilidad de elegir el idioma antes de entrar.

## Arquitectura y flujo

- `AuthFormComponent` toma los textos de `TranslationService.t()`, que depende de `LayoutService.language()`. El idioma se guarda en `localStorage` (`pai_lang`), así que la elección de la pantalla de acceso se mantiene después de entrar.
- **Selector de idioma:** un selector segmentado «Castellano / Català» en la cabecera del formulario, con el mismo patrón que el modal de bienvenida.
- **Mensajes guardados como clave de traducción** (`AuthMessage`) y no como texto. Así, un error o el aviso de sesión caducada que ya está en pantalla cambia de idioma al momento si el usuario cambia de idioma.
- **Errores del backend:** se traducen según el código de estado y no por el texto en castellano que llega del servidor.
  - Login: un 400 es «credenciales incorrectas»; cualquier otro código da el error genérico.
  - Registro: un 400 es «correo ya registrado» (el único 400 del endpoint); cualquier otro código da el error genérico.
- **El formulario es ahora un `<form>` con `ngSubmit`:** Enter envía el formulario y los campos llevan `name` y `autocomplete`, para que el navegador recuerde las credenciales.

## Archivos modificados

1. `frontend/src/app/services/translations.es.ts` y `translations.ca.ts`: claves nuevas `authLanguageLabel`, `authLoginError`, `authRegisterError`, `authInvalidCredentials`, `authEmailTaken`, `authRegisterSuccess` y `authSessionExpired`.
2. `frontend/src/app/features/auth/components/auth-form/auth-form.component.ts`: traducciones, selector de idioma, mensajes como claves y `submit()`/`toggleMode()`.
3. `frontend/src/app/features/auth/components/auth-form/auth-form.component.html`: plantilla traducida, sin estilos inline, con BEM y `btn-primary` en el botón principal.
4. `frontend/src/app/features/auth/components/auth-form/auth-form.component.scss` (nuevo): estilos BEM (`.auth-form__*`) con las variables de `_variables.scss`.
5. `frontend/src/app/features/auth/components/auth-form/auth-form.component.spec.ts`: reescrito con clics y escritura en el DOM real, y comprobación de los textos en ambos idiomas.

## Decisiones técnicas

- Los estilos inline con colores fijos (azul `#2980b9` y otros) incumplían AGENTS.md §5. Al tocar la plantilla, se pasaron a SCSS con la paleta corporativa. **Cambio visual:** el botón y los enlaces pasan del azul antiguo al verde corporativo, como el resto de la aplicación.
- Se descartó traducir los mensajes en el backend o enviar códigos de error. El formulario solo necesita distinguir dos casos por endpoint, y el código de estado basta sin tocar la API, que también usan el servidor MCP y otros clientes.
- El título conserva la clave existente `authTitle` («Plataforma PAI»), igual en los dos idiomas.

## Verificación

- `npx eslint` sobre los archivos tocados, `npx ngc -p tsconfig.app.json --noEmit` y `npx tsc -p tsconfig.spec.json --noEmit`: sin errores.
- `cd frontend && npm test`: 139 archivos, 1243 tests en verde y 1 omitido. «All coverage thresholds met» (`auth-form`: 100 % de líneas y funciones, 96,87 % de ramas) y `check-zoneless` superado.
- Backend sin cambios, así que no se volvió a ejecutar su suite. La última ejecución (tarea 261) estaba en verde.
- Revisión visual en el navegador: hecha tras el despliegue, con los ajustes siguientes.

## Ajustes tras la revisión en el navegador

Revisión en producción (`plappin.org`): castellano, catalán, cambio a registro y aviso de sesión caducada, todo correcto. Se corrigieron dos detalles:

1. **Mensajes que se arrastraban al cambiar de modo.** El aviso de sesión caducada seguía visible al pasar a «Regístrate». Ahora `toggleMode()` descarta `authError` y `successMessage`. El éxito del registro sigue mostrándose porque vuelve al login sin pasar por `toggleMode()`.
2. **«Error loading AI models» en la consola sin sesión.** `ProjectsFacade` pedía `GET /api/ai/models` en el constructor, antes de iniciar sesión, y la API respondía 401. El catálogo se carga ahora en el efecto que ya cargaba historial y directorio cuando hay usuario (`frontend/src/app/features/projects/services/projects.facade.ts`), de modo que se vuelve a cargar tras cada inicio de sesión.

Tests: `auth-form.component.spec.ts` (el cambio de modo borra los mensajes) y `projects.facade.spec.ts` (sin sesión no se pide nada; al iniciar sesión se cargan catálogo, historial y directorio).

`cd frontend && npm test`: 139 archivos, 1245 tests en verde y 1 omitido. Cobertura cumplida y `check-zoneless` superado. Lint y typecheck sin errores.
