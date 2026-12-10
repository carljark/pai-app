/** Textos de las notificaciones de generación en castellano (se integran en `TRANSLATIONS_ES`). */
export const NOTIFICATIONS_ES = {
  /** Locale para la hora de inicio en el aviso de proyecto generado. */
  notifLocale: 'es-ES',
  notifGenerationErrorTitle: 'Error en la generación',
  notifGenerationErrorIntro: 'Hubo un error al generar tu proyecto:',
  notifCompleted: 'El proyecto se ha generado correctamente{time}.',
  notifCompletedAt: 'El proyecto iniciado a las {start} se ha generado correctamente{time}.',
  notifAiTime: ' (tiempo de IA: {seconds} s)',
  notifInvalidApiKey:
    'La clave de API de {provider} no es válida o ha caducado. Avisa al administrador para que la renueve.',
  notifAllProvidersFailed: 'Fallaron todos los proveedores de IA.',
  notifLastError: 'Último error: {detail}',
  notifTimeout: '{provider} no respondió a tiempo.',
  notifMultipleRas: 'Varios RA/CE',
  notifTitleGenerated: 'Proyecto generado',
  notifTitleGenerating: 'Generando proyecto',
  notifTitleQueued: 'Proyecto en cola',
  notifTitleRequeued: 'Proyecto en cola (reintento)',
};
