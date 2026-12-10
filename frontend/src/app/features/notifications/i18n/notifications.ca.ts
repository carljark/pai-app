import { NOTIFICATIONS_ES } from './notifications.es';

/** Textos de les notificacions de generació en català (s'integren a `TRANSLATIONS_CA`). */
export const NOTIFICATIONS_CA: typeof NOTIFICATIONS_ES = {
  notifLocale: 'ca-ES',
  notifGenerationErrorTitle: 'Error en la generació',
  notifGenerationErrorIntro: 'Hi ha hagut un error en generar el teu projecte:',
  notifCompleted: "El projecte s'ha generat correctament{time}.",
  notifCompletedAt: "El projecte iniciat a les {start} s'ha generat correctament{time}.",
  notifAiTime: " (temps d'IA: {seconds} s)",
  notifInvalidApiKey:
    "La clau d'API de {provider} no és vàlida o ha caducat. Avisa l'administrador perquè la renovi.",
  notifAllProvidersFailed: "Han fallat tots els proveïdors d'IA.",
  notifLastError: 'Darrer error: {detail}',
  notifTimeout: '{provider} no ha respost a temps.',
  notifMultipleRas: 'Diversos RA/CE',
  notifTitleGenerated: 'Projecte generat',
  notifTitleGenerating: 'Generant el projecte',
  notifTitleQueued: 'Projecte en cua',
  notifTitleRequeued: 'Projecte en cua (reintent)',
};
