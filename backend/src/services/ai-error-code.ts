/**
 * Códigos estables de los errores de generación con IA (tarea 273).
 *
 * El texto del error sigue en castellano para los registros y el panel de administración, pero
 * el frontend traduce solo por código: `errorCode` + `errorParams` se guardan en el proyecto y en
 * su notificación y viajan en los eventos SSE.
 */
import type { AiProviderName } from './ai-key-error';

export type AiErrorCode = 'AI_INVALID_KEY' | 'AI_ALL_FAILED' | 'AI_TIMEOUT';

export interface AiErrorInfo {
  errorCode: AiErrorCode;
  errorParams: Record<string, unknown>;
}

/** Añade el código y sus parámetros a un error. */
export const withErrorCode = <E extends Error>(error: E, errorCode: AiErrorCode, errorParams: Record<string, unknown>): E =>
  Object.assign(error, { errorCode, errorParams });

/** Código de un error, o `null` si no lo tiene (error técnico desconocido). */
export const errorCodeOf = (error: any): AiErrorInfo | null =>
  error?.errorCode ? { errorCode: error.errorCode, errorParams: error.errorParams ?? {} } : null;

/** Error final de la cascada: clave no válida si algún proveedor la rechazó; si no, el último error. */
export const allProvidersFailedCode = (lastError: any, invalidKeyProviders: AiProviderName[]): AiErrorInfo => {
  if (invalidKeyProviders.length > 0) {
    return { errorCode: 'AI_INVALID_KEY', errorParams: { providers: invalidKeyProviders } };
  }
  const cause = errorCodeOf(lastError);
  return {
    errorCode: 'AI_ALL_FAILED',
    errorParams: { lastError: String(lastError?.message || lastError || ''), ...(cause ? { cause } : {}) }
  };
};

// --- Deducción a partir del texto, solo para los datos guardados antes de la tarea 273 ---

const ERROR_PREFIX = /^Error al generar el proyecto:\s*/;
const ALL_FAILED = /^Fallaron todos los proveedores de IA\.\s*(?:Último error:\s*)?/;
const INVALID_KEY = /La clave de API de (\w+) no es válida o ha caducado/g;
const TIMEOUT = /^Timeout en (\w+)/;

const toProvider = (label: string): string => label.toLowerCase();

const timeoutCode = (text: string): AiErrorInfo | null => {
  const match = TIMEOUT.exec(text);
  return match ? { errorCode: 'AI_TIMEOUT', errorParams: { provider: toProvider(match[1]!) } } : null;
};

/** Código que corresponde a un `errorDetail` antiguo, con las reglas que usaba el frontend. */
export const errorCodeFromText = (detail: string | null | undefined): AiErrorInfo | null => {
  if (!detail) return null;
  const text = detail.replace(ERROR_PREFIX, '').trim();
  const providers = [...text.matchAll(INVALID_KEY)].map(match => toProvider(match[1]!));
  if (providers.length > 0) return { errorCode: 'AI_INVALID_KEY', errorParams: { providers } };
  if (!ALL_FAILED.test(text)) return timeoutCode(text);
  const lastError = text.replace(ALL_FAILED, '');
  const cause = timeoutCode(lastError);
  return { errorCode: 'AI_ALL_FAILED', errorParams: { lastError, ...(cause ? { cause } : {}) } };
};
