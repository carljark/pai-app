/**
 * Detección de claves de API no válidas (o ausentes) en los proveedores de IA.
 *
 * Con una clave rechazada todos los modelos del proveedor fallan igual, así que la cascada se
 * corta en el primero y el error final lo explica para que el usuario lo vea en la notificación.
 */
export type AiProviderName = 'gemini' | 'openrouter';

const PROVIDER_LABEL: Record<AiProviderName, string> = { gemini: 'Gemini', openrouter: 'OpenRouter' };

const KEY_ERROR_PATTERNS = [/API_KEY_INVALID/i, /API key not valid/i, /API_KEY no está configurada/i, /User not found/i];

/** Marca un error como de clave inválida del proveedor indicado. */
export const markInvalidApiKey = <E extends Error>(error: E, provider: AiProviderName): E =>
  Object.assign(error, { invalidApiKey: provider });

/**
 * `true` si el error se debe a una clave rechazada (401) o ausente. El 403 no cuenta: en
 * OpenRouter significa que la moderación ha bloqueado la petición, no que la clave falle.
 */
export const isInvalidApiKeyError = (error: any): boolean => {
  if (!error) return false;
  if (error.invalidApiKey) return true;
  if (error.status === 401) return true;
  const message = String(error.message ?? '');
  return KEY_ERROR_PATTERNS.some(pattern => pattern.test(message));
};

/** Texto para el usuario cuando un proveedor rechaza la clave. */
export const invalidApiKeyMessage = (provider: AiProviderName): string =>
  `La clave de API de ${PROVIDER_LABEL[provider]} no es válida o ha caducado. Avisa al administrador para que la renueve.`;

/** Mensaje final cuando fallan todos los proveedores: prioriza explicar las claves inválidas. */
export const allProvidersFailedMessage = (lastError: any, invalidKeyProviders: AiProviderName[]): string => {
  if (invalidKeyProviders.length > 0) {
    return `Fallaron todos los proveedores de IA. ${invalidKeyProviders.map(invalidApiKeyMessage).join(' ')}`;
  }
  return `Fallaron todos los proveedores de IA. Último error: ${lastError?.message || lastError}`;
};
