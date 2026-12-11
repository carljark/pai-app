import { describe, it, expect } from 'vitest';
import { NOTIFICATIONS_ES } from '../i18n/notifications.es';
import { NOTIFICATIONS_CA } from '../i18n/notifications.ca';
import { AppNotification } from '../models/notification.model';
import {
  completedMessage,
  generationErrorMessage,
  projectErrorText,
  translateGenerationError,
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

  it('traduce la clave de API no válida por su código, de uno o varios proveedores', () => {
    const fields = { errorCode: 'AI_INVALID_KEY', errorParams: { providers: ['openrouter'] } };
    expect(translateGenerationError(fields, INVALID_KEY_ES, NOTIFICATIONS_CA)).toBe(
      "La clau d'API de OpenRouter no és vàlida o ha caducat. Avisa l'administrador perquè la renovi.",
    );
    expect(
      translateGenerationError(
        { errorCode: 'AI_INVALID_KEY', errorParams: { providers: ['openrouter', 'gemini'] } },
        '',
        NOTIFICATIONS_ES,
      ),
    ).toBe(
      'La clave de API de OpenRouter no es válida o ha caducado. Avisa al administrador para que la renueve. ' +
        'La clave de API de Gemini no es válida o ha caducado. Avisa al administrador para que la renueve.',
    );
    expect(
      translateGenerationError({ errorCode: 'AI_INVALID_KEY' }, 'respaldo', NOTIFICATIONS_ES),
    ).toBe('');
  });

  it('traduce el fallo de todos los proveedores, con el último error o su causa traducida', () => {
    expect(
      translateGenerationError(
        { errorCode: 'AI_ALL_FAILED', errorParams: { lastError: 'HTTP 503' } },
        'texto',
        NOTIFICATIONS_CA,
      ),
    ).toBe("Han fallat tots els proveïdors d'IA. Darrer error: HTTP 503");
    const cause = { errorCode: 'AI_TIMEOUT', errorParams: { provider: 'openrouter' } };
    expect(
      translateGenerationError(
        { errorCode: 'AI_ALL_FAILED', errorParams: { lastError: 'Timeout en OpenRouter', cause } },
        '',
        NOTIFICATIONS_CA,
      ),
    ).toBe("Han fallat tots els proveïdors d'IA. Darrer error: OpenRouter no ha respost a temps.");
    expect(translateGenerationError({ errorCode: 'AI_ALL_FAILED' }, '', NOTIFICATIONS_ES)).toBe(
      'Fallaron todos los proveedores de IA. Último error: ',
    );
  });

  it('traduce el tiempo agotado con el nombre del proveedor', () => {
    expect(
      translateGenerationError(
        { errorCode: 'AI_TIMEOUT', errorParams: { provider: 'gemini' } },
        '',
        NOTIFICATIONS_ES,
      ),
    ).toBe('Gemini no respondió a tiempo.');
    expect(
      translateGenerationError(
        { errorCode: 'AI_TIMEOUT', errorParams: { provider: 'otro' } },
        '',
        NOTIFICATIONS_ES,
      ),
    ).toBe('otro no respondió a tiempo.');
    expect(translateGenerationError({ errorCode: 'AI_TIMEOUT' }, '', NOTIFICATIONS_ES)).toBe(
      ' no respondió a tiempo.',
    );
  });

  it('sin código o con un código desconocido muestra el detalle tal cual, sin comparar texto', () => {
    expect(translateGenerationError({}, INVALID_KEY_ES, NOTIFICATIONS_CA)).toBe(INVALID_KEY_ES);
    expect(translateGenerationError({ errorCode: 'OTRO' }, 'Fallo raro', NOTIFICATIONS_CA)).toBe(
      'Fallo raro',
    );
    expect(translateGenerationError({ errorCode: null }, undefined, NOTIFICATIONS_CA)).toBe('');
  });

  it('compone el mensaje de error por código o con el detalle, el error o el mensaje', () => {
    expect(
      generationErrorMessage(
        notif({
          errorCode: 'AI_TIMEOUT',
          errorParams: { provider: 'openrouter' },
          errorDetail: 'x',
        }),
        NOTIFICATIONS_CA,
      ),
    ).toBe(`${NOTIFICATIONS_CA.notifGenerationErrorIntro}\nOpenRouter no ha respost a temps.`);
    expect(generationErrorMessage(notif({ errorDetail: 'X' }), NOTIFICATIONS_CA)).toBe(
      `${NOTIFICATIONS_CA.notifGenerationErrorIntro}\nX`,
    );
    expect(generationErrorMessage(notif({ error: 'Y' }), NOTIFICATIONS_ES)).toContain('\nY');
    expect(generationErrorMessage(notif({ message: 'Z' }), NOTIFICATIONS_ES)).toContain('\nZ');
  });

  it('da el error de un proyecto solo si está en error', () => {
    const coded = { errorCode: 'AI_TIMEOUT', errorParams: { provider: 'openrouter' } };
    expect(projectErrorText({ status: 'error', ...coded }, NOTIFICATIONS_CA)).toBe(
      'OpenRouter no ha respost a temps.',
    );
    expect(projectErrorText({ status: 'error', error: 'Viejo' }, NOTIFICATIONS_CA)).toBe('Viejo');
    expect(projectErrorText({ status: 'error' }, NOTIFICATIONS_CA)).toBeNull();
    expect(projectErrorText({ status: 'borrador', ...coded }, NOTIFICATIONS_CA)).toBeNull();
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

  it('traduce el título por su tipo y deja tal cual el resto', () => {
    const cases: [string, string][] = [
      ['queued', 'notifTitleQueued'],
      ['requeued', 'notifTitleRequeued'],
      ['generating', 'notifTitleGenerating'],
      ['generated', 'notifTitleGenerated'],
      ['error', 'notifGenerationErrorTitle'],
    ];
    for (const [kind, key] of cases) {
      const texts = NOTIFICATIONS_CA as Record<string, string>;
      expect(translateNotificationTitle({ kind, title: 'Proyecto' }, NOTIFICATIONS_CA)).toBe(
        texts[key],
      );
    }
    // Sin tipo no se compara el texto: un título del backend en castellano queda igual
    expect(translateNotificationTitle({ title: 'Proyecto Generado' }, NOTIFICATIONS_CA)).toBe(
      'Proyecto Generado',
    );
    expect(
      translateNotificationTitle({ kind: 'otro', title: 'Mi proyecto' }, NOTIFICATIONS_CA),
    ).toBe('Mi proyecto');
    expect(translateNotificationTitle({}, NOTIFICATIONS_CA)).toBe('');
  });
});
