# Tarea 274: Invitaciones con enlace y recuperación de contraseña por correo

Plan: [`planes/274_plan_invitaciones_y_recuperacion_contrasena.md`](../planes/274_plan_invitaciones_y_recuperacion_contrasena.md). Detalles de uso y configuración: [`documentation/acceso_invitaciones_y_recuperacion.md`](../documentation/acceso_invitaciones_y_recuperacion.md).

## Propósito

Hasta ahora solo se podía entrar registrándose y esperando la aprobación del administrador, y quien olvidaba la contraseña no podía recuperarla. Una tutora intentó entrar el 10/12/2026 y no lo consiguió.

Ahora:

- el administrador **invita** con nombre y correo, y la persona entra con un clic eligiendo su contraseña;
- cualquiera puede **recuperar la contraseña** con un enlace por correo.

## Arquitectura

```
Panel (admin-invite) ─► POST /api/admin/users/invite ─► crea User(teacher, invitePending)
                                                       └► deliverAccessLink ─► issueAccessLink (SHA-256 + caducidad)
                                                                            └► sendMail (nodemailer / SMTP)
Correo ─► PUBLIC_URL/?invitacion=<token> ─► auth-form ─► set-password ─► POST /api/auth/accept-invitation
                                                                          └► consumeAccessLink ─► sesión (token + user)
Login ─► forgot-password ─► POST /api/auth/forgot-password (limitador, respuesta idéntica) ─► ?restablecer=<token>
```

## Archivos

### Backend

| Archivo | Cambio |
|---|---|
| `services/mailer.ts` (nuevo) | `sendMail` con nodemailer y las variables `SMTP_*`/`MAIL_FROM`. Sin SMTP, lo escribe en el log. |
| `services/access-link.service.ts` (nuevo) | `issueAccessLink` y `consumeAccessLink`: token de 32 bytes, guardado como SHA-256, de un solo uso, con caducidad de 7 días o 1 hora. |
| `services/access-mail.ts` (nuevo) | Textos de los correos en ES y CA. |
| `services/access-delivery.ts` (nuevo) | Crea el enlace y lo envía. Si el correo falla, devuelve el enlace igualmente. |
| `services/attempt-limiter.ts` (nuevo) | Limitador en memoria con ventana fija. |
| `controllers/access.controller.ts` (nuevo) | `forgotPassword`, `resetPassword` y `acceptInvitation`. |
| `controllers/admin-invite.controller.ts` (nuevo) | `inviteUser` y `resendInvitation`. |
| `controllers/auth.controller.ts` | `sessionResponse`, compartida con el login, y `maskEmail` exportada. |
| `models/User.ts` | `invitePending`, `accessTokenHash`, `accessTokenPurpose` y `accessTokenExpires` (los tres últimos con `select: false`). |
| `routes/auth.routes.ts`, `routes/admin.routes.ts` | Rutas nuevas. |
| `mcp/tools/admin.tools.ts` | Herramienta `admin_invite_user`, que también reenvía. |
| `package.json` | `nodemailer` y `@types/nodemailer`. |

Tests:

- `access-units.test.ts`: mailer, limitador y correos. Se ejecuta en local.
- `access.test.ts`: invitar, aceptar, reenviar, caducidad, recuperación y límite de intentos. Necesita Mongo, así que se ejecuta en el CI.
- `mcp-tools.test.ts`.

### Frontend

| Archivo | Cambio |
|---|---|
| `auth/services/access-link.ts` (nuevo) | Funciones `readAccessLink`, `keepAccessLink` y `clearAccessLinkFromUrl`. |
| `auth/services/auth.facade.ts` | Nuevas `forgotPassword` y `completeAccess`, con `startSession` compartida con el login. Al abrir un enlace, cierra la sesión anterior. |
| `auth/components/set-password` (nuevo) | Pantalla «Elige tu contraseña» para la invitación y la recuperación. |
| `auth/components/forgot-password` (nuevo) | Pide el enlace en el idioma de la interfaz. |
| `auth/components/auth-form` | Muestra `set-password` si hay enlace en la URL y añade el modo «olvidé la contraseña». Los estilos comunes pasan al partial `auth/styles/_auth-fields.scss`. |
| `admin/components/admin-invite` (nuevo) | Formulario de invitación. Muestra el resultado del último envío y el enlace con un botón para copiarlo. |
| `admin/components/admin-users` | Etiqueta «Invitación pendiente» y botón «Reenviar invitación». |
| `admin/services/admin.facade.ts`, `admin/models/admin.model.ts` | Nuevas `inviteUser`, `resendInvitation` y `lastInvite`, y `invitePending` en el modelo. |
| `services/layout.service.ts` | Al normalizar la URL al arrancar, conserva `?invitacion=`/`?restablecer=` (`keepAccessLink`). Antes la normalización los borraba antes de que el formulario los leyera. |
| `auth/i18n/access.{es,ca}.ts` (nuevos) | Textos ES/CA integrados en las traducciones. |

### Configuración y documentación

- `docker-compose.yml` y `docker-compose.prod.yml`: variables `SMTP_*` y `MAIL_FROM`, vacías por defecto.
- `documentation/acceso_invitaciones_y_recuperacion.md`.

## Decisiones

- **SMTP con nodemailer, como trincaunt**, desde la cuenta de Gmail del desarrollador con contraseña de aplicación. Cambiar a otro proveedor (SES u otro buzón) solo requiere tocar las variables.
- **Un único token por usuario** con su tipo (`invite`/`reset`). Un enlace nuevo invalida el anterior, y un enlace de un tipo no sirve para el otro.
- **El enlace también se devuelve al administrador**, para que no dependa de la entregabilidad del correo.
- **La recuperación no revela qué correos existen** y tiene límite de intentos. En los registros, el correo aparece enmascarado y el token nunca.
- **Sin migración:** los campos nuevos son opcionales y los usuarios existentes no cambian.

## Verificación

- Backend:
  - typecheck limpio;
  - `access-units` y `sectioned-generation` pasan en local;
  - la suite completa, con Mongo, en el CI.
- Frontend:
  - ESLint, `ngc` y `tsc` de los specs limpios;
  - `npm test`: 1315 tests, cobertura del 90 % global y por archivo, y la comprobación zoneless.
- Producción, pendiente de autorización:
  - añadir las variables SMTP al `.env`;
  - probar con una invitación a una cuenta propia.
