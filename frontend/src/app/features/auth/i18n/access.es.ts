/** Textos de invitaciones y recuperación de contraseña en castellano (se integran en `TRANSLATIONS_ES`). */
export const ACCESS_ES = {
  // Inicio de sesión
  authForgotLink: '¿Has olvidado la contraseña?',
  authForgotSubtitle: 'Te enviaremos un enlace para elegir una contraseña nueva.',
  authForgotBtn: 'Enviar enlace',
  authForgotSent:
    'Si el correo está registrado, recibirás un enlace en unos minutos. Revisa también la carpeta de spam.',
  authForgotError: 'No se ha podido enviar el enlace. Inténtalo de nuevo.',
  authForgotTooMany: 'Demasiados intentos. Prueba de nuevo dentro de unos minutos.',
  // Elegir contraseña desde un enlace
  authInviteTitle: 'Te damos la bienvenida a Plappin',
  authInviteSubtitle: 'Elige tu contraseña para entrar.',
  authResetTitle: 'Nueva contraseña',
  authResetSubtitle: 'Elige una contraseña nueva para entrar.',
  authNewPasswordPlaceholder: 'Contraseña (mínimo 8 caracteres)',
  authConfirmPasswordPlaceholder: 'Repite la contraseña',
  authSetPasswordBtn: 'Guardar y entrar',
  authPasswordTooShort: 'La contraseña debe tener al menos 8 caracteres.',
  authPasswordMismatch: 'Las contraseñas no coinciden.',
  authLinkInvalid:
    'El enlace no es válido o ha caducado. Pide uno nuevo con «¿Has olvidado la contraseña?» o al administrador.',
  authSetPasswordError: 'No se ha podido guardar la contraseña. Inténtalo de nuevo.',
  // Panel de administración
  adminInviteTitle: 'Invitar a un docente',
  adminInviteName: 'Nombre',
  adminInviteEmail: 'Correo electrónico',
  adminInviteLang: 'Idioma del correo',
  adminInviteBtn: 'Invitar',
  adminInviteSent: 'Invitación enviada por correo a {email}.',
  adminInviteNotSent: 'No se ha podido enviar el correo a {email}. Copia el enlace y envíaselo tú.',
  adminInviteLinkLabel: 'Enlace de invitación (válido 7 días, un solo uso):',
  adminInviteCopy: 'Copiar enlace',
  adminInviteCopied: 'Copiado',
  adminInviteTaken: 'Ese correo ya tiene cuenta.',
  adminInviteError: 'No se ha podido crear la invitación.',
  adminInvitePending: 'Invitación pendiente',
  adminInviteResend: 'Reenviar invitación',
};
