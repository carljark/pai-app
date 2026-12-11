import { fill } from '../../admin/i18n/fill';
import { NOTIFICATIONS_ES } from '../i18n/notifications.es';
import {
  AppNotification,
  GenerationErrorCode,
  GenerationErrorFields,
  NotificationKind,
} from '../models/notification.model';

/**
 * Textos de las notificaciones de generación en el idioma activo (tareas 269 y 273).
 *
 * El backend envía códigos estables (`kind` para el tipo de aviso y `errorCode` + `errorParams`
 * para los errores de IA) y aquí se traducen. Nunca se compara texto: lo que llega sin código
 * (un título de proyecto o un error técnico desconocido) se muestra tal cual.
 */
type NotificationTexts = typeof NOTIFICATIONS_ES;

const KIND_TITLES: Record<NotificationKind, keyof NotificationTexts> = {
  queued: 'notifTitleQueued',
  requeued: 'notifTitleRequeued',
  generating: 'notifTitleGenerating',
  generated: 'notifTitleGenerated',
  error: 'notifGenerationErrorTitle',
};

const PROVIDER_LABELS: Record<string, string> = { openrouter: 'OpenRouter', gemini: 'Gemini' };

const providerLabel = (provider: unknown): string =>
  PROVIDER_LABELS[String(provider)] ?? String(provider ?? '');

type ErrorParams = Record<string, unknown>;

const ERROR_TEXTS: Record<GenerationErrorCode, (p: ErrorParams, t: NotificationTexts) => string> = {
  AI_INVALID_KEY: (p, t) =>
    (Array.isArray(p['providers']) ? p['providers'] : [])
      .map((provider) => fill(t.notifInvalidApiKey, { provider: providerLabel(provider) }))
      .join(' '),
  AI_TIMEOUT: (p, t) => fill(t.notifTimeout, { provider: providerLabel(p['provider']) }),
  AI_ALL_FAILED: (p, t) => {
    const cause = p['cause'] as GenerationErrorFields | undefined;
    const detail = translateErrorCode(cause, t) ?? String(p['lastError'] ?? '');
    return `${t.notifAllProvidersFailed} ${fill(t.notifLastError, { detail })}`;
  },
};

/** Texto traducido de un código de error, o `null` si no hay código o no se conoce. */
function translateErrorCode(
  fields: GenerationErrorFields | null | undefined,
  t: NotificationTexts,
): string | null {
  const render = fields?.errorCode
    ? ERROR_TEXTS[fields.errorCode as GenerationErrorCode]
    : undefined;
  return render ? render(fields?.errorParams ?? {}, t) : null;
}

/** Error de generación en el idioma activo; sin código conocido, el detalle técnico tal cual. */
export function translateGenerationError(
  fields: GenerationErrorFields,
  fallback: string | null | undefined,
  t: NotificationTexts,
): string {
  return translateErrorCode(fields, t) ?? fallback ?? '';
}

/** Error de un proyecto fallido en el idioma activo, o `null` si no está en error o no hay detalle. */
export function projectErrorText(
  project: GenerationErrorFields & { status?: string; errorDetail?: string; error?: string },
  t: NotificationTexts,
): string | null {
  if (project.status !== 'error') return null;
  return translateGenerationError(project, project.errorDetail || project.error, t) || null;
}

/** Mensaje del aviso de error de generación. */
export function generationErrorMessage(notif: AppNotification, t: NotificationTexts): string {
  const detail = translateGenerationError(
    notif,
    notif.errorDetail || notif.error || notif.message,
    t,
  );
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

/** Título por el tipo de aviso; sin tipo conocido (p. ej. el título de un proyecto), tal cual. */
export function translateNotificationTitle(
  item: { kind?: string | null; title?: string },
  t: NotificationTexts,
): string {
  const key = item.kind ? KIND_TITLES[item.kind as NotificationKind] : undefined;
  return key ? t[key] : item.title || '';
}
