import { fill } from '../../admin/i18n/fill';
import { NOTIFICATIONS_ES } from '../i18n/notifications.es';
import { AppNotification } from '../models/notification.model';

/**
 * Textos de las notificaciones de generación en el idioma activo.
 *
 * El backend guarda y envía los mensajes en castellano. Aquí se reconocen los conocidos
 * (clave de API no válida, fallo de todos los proveedores, tiempo agotado) y se traducen;
 * así también cambian de idioma las notificaciones ya guardadas. Un error técnico
 * desconocido se muestra tal cual.
 */
type NotificationTexts = typeof NOTIFICATIONS_ES;

const ERROR_PREFIX = /^Error al generar el proyecto:\s*/;
const ALL_FAILED = /^Fallaron todos los proveedores de IA\.\s*/;
const LAST_ERROR = /^Último error:\s*/;
const INVALID_KEY = /La clave de API de (\w+) no es válida o ha caducado/g;
const TIMEOUT = /^Timeout en (\w+)/;

const BACKEND_TITLES: Record<string, keyof NotificationTexts> = {
  'Proyecto Generado': 'notifTitleGenerated',
  'Error de Generación': 'notifGenerationErrorTitle',
  'Generando Proyecto': 'notifTitleGenerating',
  'Proyecto en Cola': 'notifTitleQueued',
  'Proyecto en Cola (Reintento)': 'notifTitleRequeued',
};

const translateSingleError = (text: string, t: NotificationTexts): string => {
  const timeout = TIMEOUT.exec(text);
  return timeout ? fill(t.notifTimeout, { provider: timeout[1]! }) : text;
};

/** Traduce el detalle de un error de generación enviado por el backend. */
export function translateErrorDetail(
  detail: string | null | undefined,
  t: NotificationTexts,
): string {
  if (!detail) return '';
  const text = detail.replace(ERROR_PREFIX, '').trim();
  const providers = [...text.matchAll(INVALID_KEY)].map((match) => match[1]!);
  if (providers.length > 0) {
    return providers.map((provider) => fill(t.notifInvalidApiKey, { provider })).join(' ');
  }
  if (!ALL_FAILED.test(text)) return translateSingleError(text, t);
  const last = text.replace(ALL_FAILED, '').replace(LAST_ERROR, '');
  return `${t.notifAllProvidersFailed} ${fill(t.notifLastError, { detail: translateSingleError(last, t) })}`;
}

/** Mensaje del aviso de error de generación. */
export function generationErrorMessage(notif: AppNotification, t: NotificationTexts): string {
  const detail = translateErrorDetail(notif.errorDetail || notif.error || notif.message, t);
  return `${t.notifGenerationErrorIntro}\n${detail}`;
}

/** Mensaje del aviso de proyecto generado, con la hora de inicio y el tiempo de IA si se conocen. */
export function completedMessage(notif: AppNotification, t: NotificationTexts): string {
  const time = notif.generationTimeMs
    ? fill(t.notifAiTime, { seconds: (notif.generationTimeMs / 1000).toFixed(1) })
    : '';
  const startedAt = notif.generationStartedAt ? new Date(notif.generationStartedAt) : null;
  if (!startedAt || isNaN(startedAt.getTime())) return fill(t.notifCompleted, { time });
  const start = startedAt.toLocaleTimeString(t.notifLocale, { hour: '2-digit', minute: '2-digit' });
  return fill(t.notifCompletedAt, { start, time });
}

/** Traduce los títulos fijos que pone el backend; el resto (títulos de proyecto) no cambia. */
export function translateNotificationTitle(
  title: string | undefined,
  t: NotificationTexts,
): string {
  if (!title) return '';
  const key = BACKEND_TITLES[title];
  return key ? t[key] : title;
}
