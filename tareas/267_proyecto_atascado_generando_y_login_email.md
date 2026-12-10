# Tarea 267: Proyecto atascado en «generando» y login sensible a mayúsculas

## Propósito

El 10-12-2026 se detectaron dos problemas en producción:

1. Un proyecto se quedó indefinidamente en «procesando» (`status: 'generando'`).
2. Una usuaria no pudo iniciar sesión (dos respuestas `400 Credenciales inválidas`).

## Diagnóstico

### Generación

- **Causa externa:** OpenRouter responde `401 User not found` a todos los modelos. La clave `OPENROUTER_API_KEY` de producción ya no es válida (cuenta o clave eliminada). Gemini está desactivado, así que no hay proveedor de respaldo y la generación falla en 1,7 s.
- **Fallo de código:** al guardar el error, `saveProjectError` asignaba el array `cascadeLog` a `errorCascadeLog`, que en el esquema de `Project` es `String`. Mongoose lanzaba `ValidationError`, el `save()` fallaba y el proyecto nunca pasaba a `error`: se quedaba en `generando`. La excepción además cortaba el bucle de `processQueue`, de modo que los proyectos en cola tras él no se procesaban hasta el siguiente disparo.
- El test existente usaba un objeto simulado con `save` mockeado, por lo que la validación del esquema nunca se ejercitaba.

### Login

- `login` y `register` buscaban el email tal cual. Un email escrito con mayúsculas (autocapitalización en móviles o Mac) o con un espacio final (autocompletado) no coincide con el guardado y devuelve «Credenciales inválidas».
- No se registraba nada en los logs al fallar un login, así que no se podía saber si el usuario no existía o la contraseña era incorrecta.

## Cambios

- `backend/src/services/queue.service.ts`: `formatCascadeLog()` guarda la cascada como texto, una línea por intento.
- `backend/src/controllers/auth.controller.ts`:
  - `normalizeEmail()` (trim + minúsculas) en registro y login;
  - `rejectLogin()` deja `[Auth] Login fallido (usuario inexistente | contraseña incorrecta): ab***@dominio` en el log. El email va enmascarado.
- `backend/src/models/User.ts`: `email` con `lowercase: true, trim: true`, para que cualquier otra vía de alta también normalice. Los 21 usuarios de producción ya tienen el email en minúsculas y sin espacios, así que no hace falta migración.
- Tests: `auth.test.ts` (login con mayúsculas y espacios, duplicado normalizado, log del fallo) y `queue.service.test.ts` (la cascada se guarda como String y valida contra el esquema real).

## Decisiones

- El proyecto atascado no se corrige a mano: al reiniciar, el backend devuelve los proyectos `generando` a `en_cola` y los reintenta. Con la clave de OpenRouter aún inválida, ahora terminará en `error` (visible y reintentable) en lugar de quedarse colgado.
- El mensaje al usuario sigue siendo genérico («Credenciales inválidas») para no revelar qué emails existen; el motivo concreto solo aparece en el log del servidor.

## Resultado tras el despliegue

- Tras el reinicio del despliegue, el proyecto atascado volvió a la cola y OpenRouter ya respondía con la misma clave: el `401 User not found` fue un fallo transitorio de OpenRouter, no una clave revocada.
- La tarea 268 hace que, cuando una clave sí se rechace, la notificación lo explique.
