# Plan 274: Invitaciones con enlace y recuperación de contraseña por correo

> **Fecha:** 11 de diciembre de 2026
> **Estado:** Implementado (tarea 274)
> **Remitente decidido:** la cuenta de Gmail del desarrollador (SMTP de Gmail con contraseña de aplicación, como trincaunt).
> **Partes afectadas:** backend / frontend / despliegue (variables SMTP)

---

## 1. Objetivo

Hoy solo se puede entrar registrándose y recordando la contraseña. Si alguien la olvida, no hay manera de recuperarla. Por ejemplo, una tutora intentó entrar el 10/12 y no pudo.

Se proponen dos cosas, ambas con un enlace de un solo uso que caduca:

- **Invitación:** desde el panel de administración se invita con nombre y correo. Pulsando el enlace, la persona elige su contraseña y entra con la cuenta ya aprobada.
- **«¿Has olvidado la contraseña?»:** en el inicio de sesión.

El correo se envía por SMTP, igual que trincaunt, con `nodemailer` y las variables `SMTP_*` y `MAIL_FROM`. La invitación muestra además el enlace para copiarlo, por si el correo no llega.

## 2. Escenarios

- **Escenario: el administrador invita a un docente nuevo**
  - **Dado** un administrador y un correo sin cuenta
  - **Cuando** invita con nombre y correo
  - **Entonces**:
    - se crea la cuenta con rol `teacher` y sin contraseña utilizable;
    - se envía el correo;
    - la respuesta incluye el enlace para copiarlo.
- **Escenario: invitar a un correo que ya tiene cuenta**
  - **Entonces** se responde 409 y no se envía nada.
- **Escenario: reenviar la invitación**
  - **Dado** un usuario invitado que no ha aceptado
  - **Entonces** se genera un enlace nuevo y el anterior deja de valer.
- **Escenario: aceptar la invitación**
  - **Dado** un enlace válido
  - **Cuando** la persona elige una contraseña de al menos 8 caracteres
  - **Entonces**:
    - se guarda la contraseña;
    - el enlace deja de valer;
    - se devuelve la sesión iniciada, con token y usuario.
- **Escenario: enlace caducado o ya usado**
  - **Entonces** se responde 400 «El enlace no es válido o ha caducado» y no se cambia nada.
- **Escenario: pedir recuperación de contraseña**
  - **Cuando** alguien pide recuperar la contraseña de un correo
  - **Entonces** se responde siempre lo mismo, exista o no la cuenta, y solo se envía correo si existe.
- **Escenario: restablecer la contraseña**
  - El enlace es válido 1 hora y sirve una sola vez.
  - Al usarlo, se cambia la contraseña y se inicia la sesión.
- **Escenario: demasiadas peticiones**
  - Más de 5 peticiones de recuperación por correo o por IP en 15 minutos reciben 429.
- **Escenario: sin SMTP configurado**
  - En desarrollo, el correo se escribe en el log.
  - En producción se registra que no se envió.
  - La invitación sigue devolviendo el enlace.
- **Escenario (frontend): pantalla de bienvenida**
  - Al abrir `/?invitacion=<token>`, se muestra el formulario «Elige tu contraseña» en ES/CA y, al enviarlo, se entra en la aplicación.

## 3. Alternativas

| Opción | Ventajas | Inconvenientes |
|---|---|---|
| **A. SMTP con nodemailer, como trincaunt (recomendada)** | Mismo patrón y código ya probados en el EC2. Sin servicios nuevos. | Hace falta una cuenta SMTP para Plappin (ver §6). |
| B. Amazon SES | Buena entregabilidad y remitente `@plappin.org`. | Verificación de dominio y salida del sandbox. Más configuración. |
| C. Solo copiar el enlace | Sin infraestructura. | No hay recuperación de contraseña autónoma. |

A incluye C como respaldo: el enlace se puede copiar desde el panel. Cambiar después a SES solo requiere tocar las variables, porque SES también ofrece SMTP.

Los tokens siguen el patrón de trincaunt:

- 32 bytes aleatorios;
- en la base de datos se guarda solo su SHA-256, con la caducidad y `select: false`;
- de un solo uso.

Las invitaciones caducan en 7 días y la recuperación en 1 hora. Un único par de campos sirve para ambas, con `tokenPurpose: 'invite' | 'reset'`.

## 4. Cambios por archivo

| Archivo | Cambio | Capa |
|---|---|---|
| `backend/package.json` | Añadir `nodemailer` y `@types/nodemailer`. | config |
| `backend/src/services/mailer.ts` (nuevo) | `sendMail(to, subject, text, html?)`. Sin `SMTP_HOST`, lo escribe en el log y no lo envía. | infrastructure |
| `backend/src/services/access-link.service.ts` (nuevo) | Funciones `issueAccessLink(user, purpose)`, que devuelve la URL, y `consumeAccessLink(token, purpose, password)`. Hash SHA-256 y caducidad. | application |
| `backend/src/services/access-mail.ts` (nuevo) | Textos de los correos de invitación y de recuperación (ES y CA según el idioma de la petición), con un enlace a `PUBLIC_URL`. | application |
| `backend/src/utils/attempt-limiter.ts` (nuevo) | Limitador en memoria, como en trincaunt. | infrastructure |
| `backend/src/models/User.ts` | Añadir `accessTokenHash`, `accessTokenPurpose`, `accessTokenExpires` (todos `select: false`) e `invitedAt`. | domain |
| `backend/src/controllers/auth.controller.ts` + `auth.routes.ts` | Nuevos endpoints: `POST /forgot-password`, `POST /reset-password` y `POST /accept-invitation`. Los dos últimos devuelven la sesión. | presentation |
| `backend/src/controllers/admin.controller.ts` + `admin.routes.ts` | Nuevos endpoints: `POST /admin/users/invite` y `POST /admin/users/:id/invite` para reenviar. | presentation |
| `backend/src/mcp/tools/admin.tools.ts` | Herramienta `admin_invite_user`. | presentation |
| `docker-compose.prod.yml`, `docker-compose.yml`, `.env.example` | Variables `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` y `MAIL_FROM`. | config |
| `frontend/.../auth/components/auth-form` | Enlace «¿Has olvidado la contraseña?» y vista para pedir la recuperación. | presentation |
| `frontend/.../auth/components/set-password` (nuevo) | Formulario «Elige tu contraseña» para la invitación y la recuperación. Se activa con `?invitacion=` o `?restablecer=`. | presentation |
| `frontend/.../auth/services/auth.facade.ts` | `forgotPassword`, `resetPassword` y `acceptInvitation`. Las dos últimas guardan la sesión. | application |
| `frontend/.../admin/components/admin-users` | Formulario «Invitar», botón «Reenviar invitación», etiqueta «Invitado (pendiente)» y botón «Copiar enlace». | presentation |
| `frontend/.../i18n` (ES/CA) | Textos nuevos. | presentation |
| Tests backend | `access-link.test.ts`, `auth-recovery.test.ts`, `admin-invite.test.ts`, con el mailer simulado. | — |
| Specs frontend | `set-password`, `auth-form`, `admin-users` y `auth.facade`. | — |
| `documentation/acceso_invitaciones_y_recuperacion.md` (nuevo) | Flujo, variables y cómo configurar el SMTP. | — |

No hace falta migración: los campos nuevos son opcionales.

## 5. Tareas

- [ ] Rama `feature/274_invitaciones_y_recuperacion`.
- [ ] Backend:
  - [ ] mailer, servicio de enlaces, limitador y modelo;
  - [ ] endpoints de autenticación y de administración, más la herramienta MCP;
  - [ ] tests.
- [ ] Frontend:
  - [ ] fachada y `set-password`;
  - [ ] recuperación en `auth-form`;
  - [ ] invitaciones en `admin-users`;
  - [ ] i18n ES/CA y specs.
- [ ] Compose y `.env.example`, y la documentación.
- [ ] Lint, typecheck, suites completas, CI e integración en `main`.
- [ ] Producción, con tu autorización: añadir las variables SMTP al `.env` y probar con una invitación a una cuenta tuya.
- [ ] Invitar a la tutora.

## 6. Riesgos y verificación prevista

- **Remitente y credenciales SMTP (decisión tuya).** trincaunt envía desde un Gmail personal con contraseña de aplicación. Para Plappin conviene un remitente propio, por ejemplo `eva@plappin.org` o `no-responder@plappin.org`, si el dominio tiene correo con SMTP. Reutilizar el Gmail de trincaunt funciona, pero los correos llegarían desde esa dirección. Sin SMTP, todo funciona igual copiando el enlace.
- **Seguridad:**
  - tokens solo hasheados en la base de datos, de un solo uso y con caducidad;
  - respuesta idéntica exista o no la cuenta;
  - limitador de peticiones;
  - aceptar una invitación borra el token;
  - nunca se registran el token ni el correo completos.
- **Entregabilidad:** el correo de Gmail puede acabar en spam en los dominios de los institutos. El enlace para copiar es el respaldo.
- **Límites de tamaño:**
  - `auth-form` tiene 86 + 69 líneas, así que la nueva vista va en un componente propio;
  - `admin-users` tiene 64 + 67, así que el formulario de invitación puede ir en un subcomponente;
  - funciones de 25 líneas como máximo.
- **Calidad:**
  - cobertura por archivo del 90 %;
  - paridad ES/CA en la interfaz y en los correos;
  - zoneless: solo signals.
- **Verificación:**
  - `npm run typecheck` y `npm test` en el backend (con Mongo, en el CI);
  - ESLint, `ngc` y `npm test` en el frontend;
  - prueba manual en producción con un correo tuyo antes de invitar a la tutora.
