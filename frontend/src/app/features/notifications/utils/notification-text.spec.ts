import { describe, it, expect } from 'vitest';
import { NOTIFICATIONS_ES } from '../i18n/notifications.es';
import { NOTIFICATIONS_CA } from '../i18n/notifications.ca';
import { AppNotification } from '../models/notification.model';
import {
  completedMessage,
  generationErrorMessage,
  translateErrorDetail,
  translateNotificationTitle,
} from './notification-text';

const notif = (fields: Partial<AppNotification>) =>
  ({
    id: '1',
    type: 'INFO',
    title: '',
    message: '',
    timestamp: new Date(),
    read: false,
    ...fields,
  }) as AppNotification;

const INVALID_KEY_ES =
  'Fallaron todos los proveedores de IA. La clave de API de OpenRouter no es válida o ha caducado. Avisa al administrador para que la renueve.';

describe('notification-text', () => {
  it('las dos lenguas tienen las mismas claves', () => {
    expect(Object.keys(NOTIFICATIONS_CA).sort()).toEqual(Object.keys(NOTIFICATIONS_ES).sort());
  });

  it('traduce la clave de API no válida, también con el prefijo de la notificación guardada', () => {
    expect(translateErrorDetail(INVALID_KEY_ES, NOTIFICATIONS_CA)).toBe(
      "La clau d'API de OpenRouter no és vàlida o ha caducat. Avisa l'administrador perquè la renovi.",
    );
    expect(
      translateErrorDetail(`Error al generar el proyecto: ${INVALID_KEY_ES}`, NOTIFICATIONS_ES),
    ).toBe(
      'La clave de API de OpenRouter no es válida o ha caducado. Avisa al administrador para que la renueve.',
    );
  });

  it('traduce el fallo de todos los proveedores y el tiempo agotado', () => {
    expect(
      translateErrorDetail(
        'Fallaron todos los proveedores de IA. Último error: HTTP 503',
        NOTIFICATIONS_CA,
      ),
    ).toBe("Han fallat tots els proveïdors d'IA. Darrer error: HTTP 503");
    expect(
      translateErrorDetail(
        'Fallaron todos los proveedores de IA. Último error: Timeout en OpenRouter (20m): el proveedor no respondió a tiempo',
        NOTIFICATIONS_CA,
      ),
    ).toBe("Han fallat tots els proveïdors d'IA. Darrer error: OpenRouter no ha respost a temps.");
    expect(translateErrorDetail('Timeout en Gemini (20m)', NOTIFICATIONS_ES)).toBe(
      'Gemini no respondió a tiempo.',
    );
  });

  it('deja tal cual los errores desconocidos y vacíos', () => {
    expect(translateErrorDetail('Fallo raro', NOTIFICATIONS_CA)).toBe('Fallo raro');
    expect(translateErrorDetail(undefined, NOTIFICATIONS_CA)).toBe('');
  });

  it('compone el mensaje de error con el detalle, el error o el mensaje', () => {
    expect(generationErrorMessage(notif({ errorDetail: 'X' }), NOTIFICATIONS_CA)).toBe(
      `${NOTIFICATIONS_CA.notifGenerationErrorIntro}\nX`,
    );
    expect(generationErrorMessage(notif({ error: 'Y' }), NOTIFICATIONS_ES)).toContain('\nY');
    expect(generationErrorMessage(notif({ message: 'Z' }), NOTIFICATIONS_ES)).toContain('\nZ');
  });

  it('compone el mensaje de proyecto generado con hora de inicio y tiempo de IA', () => {
    const start = new Date(2026, 11, 10, 16, 5);
    expect(
      completedMessage(
        notif({ generationStartedAt: start, generationTimeMs: 12345 }),
        NOTIFICATIONS_CA,
      ),
    ).toBe("El projecte iniciat a les 16:05 s'ha generat correctament (temps d'IA: 12.3 s).");
    expect(completedMessage(notif({ generationStartedAt: 'no-es-fecha' }), NOTIFICATIONS_ES)).toBe(
      'El proyecto se ha generado correctamente.',
    );
  });

  it('traduce solo los títulos fijos del backend', () => {
    expect(translateNotificationTitle('Proyecto Generado', NOTIFICATIONS_CA)).toBe(
      'Projecte generat',
    );
    expect(translateNotificationTitle('Mi proyecto', NOTIFICATIONS_CA)).toBe('Mi proyecto');
    expect(translateNotificationTitle(undefined, NOTIFICATIONS_CA)).toBe('');
  });
});
