# Invitaciones y recuperación de contraseña

Las dos funciones usan un **enlace de un solo uso** que abre la pantalla «Elige tu contraseña» y deja la sesión iniciada.

| | Invitación | Recuperación |
|---|---|---|
| Quién la pide | Un administrador, desde el panel (*Usuarios*) o con la herramienta MCP `admin_invite_user` | Cualquiera, con «¿Has olvidado la contraseña?» en el inicio de sesión |
| Endpoint que crea el enlace | `POST /api/admin/users/invite` (nueva cuenta) y `POST /api/admin/users/:id/invite` (reenvío) | `POST /api/auth/forgot-password` |
| Endpoint que lo usa | `POST /api/auth/accept-invitation` | `POST /api/auth/reset-password` |
| Validez | 7 días | 1 hora |
| URL | `PUBLIC_URL/?invitacion=<token>` | `PUBLIC_URL/?restablecer=<token>` |

## Funcionamiento

- **Cuenta invitada:**
  - se crea con rol `teacher`, ya aprobada, con `invitePending: true`;
  - lleva una contraseña aleatoria que nadie conoce.
  - Al aceptar la invitación, `invitePending` pasa a `false`.
  - El panel marca a los invitados pendientes y permite reenviarles la invitación.
- **Token:**
  - son 32 bytes aleatorios;
  - en el usuario solo se guarda su SHA-256 (`accessTokenHash`), con su tipo (`accessTokenPurpose`) y su caducidad (`accessTokenExpires`), todos con `select: false`;
  - un enlace nuevo invalida el anterior;
  - al usarse, se borra.
- **Recuperación:**
  - responde siempre lo mismo, exista o no la cuenta;
  - el limitador en memoria (`attempt-limiter.ts`) admite 5 peticiones por correo y 5 por IP cada 15 minutos; a partir de ahí responde 429.
- **Respaldo:** si el correo falla o no hay SMTP, la invitación se crea igualmente. La respuesta incluye `link` y `mailSent: false`, y el panel muestra el enlace con un botón para copiarlo.
- **Frontend:**
  - `access-link.ts` lee el token de la URL.
  - `LayoutService` lo conserva al normalizar la URL al arrancar.
  - `AuthFacade` cierra la sesión que hubiera en ese navegador, porque el enlace puede ser de otra persona.
  - `set-password` quita el token de la URL al usarlo o al volver al inicio de sesión.
- **Idioma del correo:** el de la interfaz desde la que se pide (`lang: 'es' | 'ca'`). En el panel se puede elegir.

## Configuración del correo (SMTP)

El backend envía con nodemailer, igual que trincaunt. Las variables van en el `.env` del EC2, y `docker-compose.prod.yml` las pasa al contenedor:

| Variable | Valor con Gmail |
|---|---|
| `SMTP_HOST` | `smtp.gmail.com` |
| `SMTP_PORT` | `587` |
| `SMTP_SECURE` | `false` (STARTTLS en el 587) |
| `SMTP_USER` | la cuenta de Gmail remitente |
| `SMTP_PASS` | una **contraseña de aplicación** de esa cuenta (Cuenta de Google → Seguridad → Verificación en dos pasos → Contraseñas de aplicaciones), no la contraseña normal |
| `MAIL_FROM` | `"Plappin <cuenta@gmail.com>"` |

Sin `SMTP_HOST` no se envía nada:

- en desarrollo, el correo se escribe en el log del backend;
- en producción, solo se avisa en el log;
- en ambos casos, el enlace se puede copiar desde el panel.

Tras cambiar el `.env`, hay que recrear el backend: `docker compose -f docker-compose.prod.yml up -d backend`.

Gmail limita los envíos a unos 500 correos al día, más que suficiente aquí. Los correos pueden acabar en spam en los dominios de los institutos; en ese caso, el respaldo es copiar el enlace.
