import { ACCESS_ES } from './access.es';

/** Textos d'invitacions i recuperació de contrasenya en català (s'integren a `TRANSLATIONS_CA`). */
export const ACCESS_CA: typeof ACCESS_ES = {
  // Inici de sessió
  authForgotLink: 'Has oblidat la contrasenya?',
  authForgotSubtitle: "T'enviarem un enllaç per triar una contrasenya nova.",
  authForgotBtn: 'Enviar enllaç',
  authForgotSent:
    "Si el correu està registrat, rebràs un enllaç d'aquí a uns minuts. Revisa també la carpeta de correu brossa.",
  authForgotError: "No s'ha pogut enviar l'enllaç. Torna-ho a provar.",
  authForgotTooMany: "Massa intents. Torna-ho a provar d'aquí a uns minuts.",
  // Triar contrasenya des d'un enllaç
  authInviteTitle: 'Et donam la benvinguda a Plappin',
  authInviteSubtitle: 'Tria la teva contrasenya per entrar.',
  authResetTitle: 'Contrasenya nova',
  authResetSubtitle: 'Tria una contrasenya nova per entrar.',
  authNewPasswordPlaceholder: 'Contrasenya (mínim 8 caràcters)',
  authConfirmPasswordPlaceholder: 'Repeteix la contrasenya',
  authSetPasswordBtn: 'Desar i entrar',
  authPasswordTooShort: 'La contrasenya ha de tenir almenys 8 caràcters.',
  authPasswordMismatch: 'Les contrasenyes no coincideixen.',
  authLinkInvalid:
    "L'enllaç no és vàlid o ha caducat. Demana'n un de nou amb «Has oblidat la contrasenya?» o a l'administrador.",
  authSetPasswordError: "No s'ha pogut desar la contrasenya. Torna-ho a provar.",
  // Panell d'administració
  adminInviteTitle: 'Convidar un docent',
  adminInviteName: 'Nom',
  adminInviteEmail: 'Correu electrònic',
  adminInviteLang: 'Idioma del correu',
  adminInviteBtn: 'Convidar',
  adminInviteSent: 'Invitació enviada per correu a {email}.',
  adminInviteNotSent: "No s'ha pogut enviar el correu a {email}. Copia l'enllaç i envia-l'hi tu.",
  adminInviteLinkLabel: "Enllaç d'invitació (vàlid 7 dies, un sol ús):",
  adminInviteCopy: "Copiar l'enllaç",
  adminInviteCopied: 'Copiat',
  adminInviteTaken: 'Aquest correu ja té compte.',
  adminInviteError: "No s'ha pogut crear la invitació.",
  adminInvitePending: 'Invitació pendent',
  adminInviteResend: 'Reenviar la invitació',
};
