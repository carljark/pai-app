import crypto from 'crypto';

/**
 * Saneador del registro de peticiones (ver documentation/registro_actividad.md). Sus reglas son
 * genéricas, no dependen de ninguna ruta: así cubren también las que se añadan en el futuro.
 */

const envNumber = (name: string, fallback: number): number => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

/** Umbrales del saneador; se pueden cambiar por variables de entorno. */
export const LOG_LIMITS = {
  /** Textos más largos se sustituyen por longitud y huella SHA-256. */
  maxString: envNumber('LOG_MAX_STRING', 500),
  /** Listas más largas se resumen en total e ids. */
  maxArray: envNumber('LOG_MAX_ARRAY', 20),
  /** Niveles de anidamiento que se conservan. */
  maxDepth: envNumber('LOG_MAX_DEPTH', 6),
  /** Tamaño máximo de cada lado (entrada o salida) ya saneado. */
  maxBytes: envNumber('LOG_MAX_BYTES', 16 * 1024)
};

export const HIDDEN = '[OCULTO]';

/** Campos cuyo valor nunca se guarda. Ampliar aquí si una ruta nueva maneja otro secreto. */
const SENSITIVE_KEY = /pass(word|wd)?|token|secret|authorization|cookie|^code$|code_?verifier|api_?key|credential|^link$|signature|^jwt$/i;

/** Valores que son secretos aunque el campo no lo diga: JWT, tokens personales y cabeceras Bearer. */
const SECRET_VALUE = [/^eyJ[\w-]+\.[\w-]+\.[\w-]*$/, /^plp_[\w-]{10,}$/, /^Bearer\s+\S+$/i];

/** Parámetros secretos dentro de URLs (enlaces de invitación y recuperación, redirecciones OAuth con `code`). */
const SECRET_URL_PARAM = /([?&#](?:token|code|access_token|refresh_token|id_token|invitacion|restablecer)=)[^&#\s"]+/gi;

const MAX_IDS = 200;

export const isSensitiveKey = (key: string): boolean => SENSITIVE_KEY.test(key);

const sha256 = (value: string): string => crypto.createHash('sha256').update(value).digest('hex');

const sanitizeString = (value: string): unknown => {
  if (SECRET_VALUE.some((pattern) => pattern.test(value))) return HIDDEN;
  if (value.length > LOG_LIMITS.maxString) {
    return { omitido: true, longitud: value.length, sha256: sha256(value) };
  }
  return value.replace(SECRET_URL_PARAM, `$1${HIDDEN}`);
};

/** MongoDB no admite claves que empiezan por `$` ni con puntos: se sustituyen por equivalentes. */
const safeKey = (key: string): string => key.replace(/^\$/, '＄').replace(/\./g, '．');

const idOf = (item: unknown): string | null => {
  if (!item || typeof item !== 'object') return null;
  const id = (item as any)._id ?? (item as any).id;
  return id === undefined || id === null ? null : String(id);
};

const sanitizeArray = (list: unknown[], depth: number): unknown => {
  if (list.length > LOG_LIMITS.maxArray) {
    const ids = list.map(idOf).filter((id): id is string => id !== null).slice(0, MAX_IDS);
    return ids.length > 0 ? { total: list.length, ids } : { total: list.length };
  }
  return list.map((item) => sanitizeValue(item, depth + 1) ?? null);
};

const sanitizeObject = (source: Record<string, unknown>, depth: number): Record<string, unknown> => {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) {
    const clean = isSensitiveKey(key) && value !== null && value !== undefined && value !== ''
      ? HIDDEN
      : sanitizeValue(value, depth + 1);
    if (clean !== undefined) result[safeKey(key)] = clean;
  }
  return result;
};

const sanitizeSpecialObject = (value: object): unknown => {
  if (Buffer.isBuffer(value) || value instanceof Uint8Array) return { binario: true, bytes: value.byteLength };
  if (value instanceof Date) return value.toISOString();
  if (typeof (value as any).toHexString === 'function') return (value as any).toHexString();
  return undefined;
};

/** Sanea un valor cualquiera respetando los umbrales de `LOG_LIMITS`. */
export const sanitizeValue = (value: unknown, depth = 0): unknown => {
  if (value === null || typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') return sanitizeString(value);
  if (typeof value === 'bigint') return String(value);
  if (typeof value !== 'object') return undefined; // funciones, símbolos, undefined
  const special = sanitizeSpecialObject(value);
  if (special !== undefined) return special;
  if (depth >= LOG_LIMITS.maxDepth) return { recortado: true };
  if (Array.isArray(value)) return sanitizeArray(value, depth);
  if (typeof (value as any).toJSON === 'function') return sanitizeValue((value as any).toJSON(), depth);
  return sanitizeObject(value as Record<string, unknown>, depth);
};

/** Sanea un lado completo (entrada o salida); si aun así es muy grande, deja solo un resumen. */
export const sanitizeForLog = (value: unknown): unknown => {
  const clean = sanitizeValue(value);
  if (clean === undefined) return undefined;
  const bytes = Buffer.byteLength(JSON.stringify(clean));
  if (bytes <= LOG_LIMITS.maxBytes) return clean;
  const keys = clean && typeof clean === 'object' && !Array.isArray(clean) ? Object.keys(clean).slice(0, 50) : undefined;
  return keys ? { recortado: true, bytes, claves: keys } : { recortado: true, bytes };
};
