import jwt from 'jsonwebtoken';
import { User } from '../models/User';

export const JWT_SECRET = process.env.JWT_SECRET || 'pai_super_secret_key_2026';

/** Vida del token de sesión web. Con la sesión deslizante, solo caduca tras este tiempo sin uso. */
export const SESSION_TTL = '7d';
/**
 * Antigüedad a partir de la cual una petición autenticada recibe un token nuevo con los datos
 * actuales del usuario. Es también el plazo máximo para que un cambio de permisos llegue a la
 * sesión si se pierde el aviso inmediato (`markSessionChanged`).
 */
export const SESSION_REFRESH_AFTER_SECONDS = 15 * 60;
/** Cabecera de respuesta con el token renovado; el interceptor del frontend lo guarda. */
export const REFRESHED_TOKEN_HEADER = 'X-Refreshed-Token';

export interface SessionUser {
  _id: unknown;
  role: string;
  name: string;
  email: string;
  canUseAi?: boolean | null;
}

export const signSessionToken = (user: SessionUser): string =>
  jwt.sign(
    { _id: user._id, role: user.role, name: user.name, email: user.email, canUseAi: user.canUseAi },
    JWT_SECRET,
    { expiresIn: SESSION_TTL }
  );

/**
 * Usuarios cuyos permisos cambiaron, con el instante (s) del cambio. Vive en memoria: el backend
 * es un único proceso y, si se reinicia, el umbral de renovación cubre lo que se pierda.
 */
const sessionChanges = new Map<string, number>();

/** Marca que los tokens de este usuario emitidos hasta ahora deben renovarse en su próxima petición. */
export const markSessionChanged = (userId: string, now = Date.now()): void => {
  const nowSeconds = Math.floor(now / 1000);
  // Pasado el umbral, cualquier token anterior al cambio ya se renueva por antigüedad
  for (const [id, changedAt] of sessionChanges) {
    if (nowSeconds - changedAt > SESSION_REFRESH_AFTER_SECONDS) sessionChanges.delete(id);
  }
  sessionChanges.set(userId, nowSeconds);
};

/** Olvida los cambios anotados (tests). */
export const clearSessionChanges = (): void => sessionChanges.clear();

/**
 * Se renueva un token con más de `SESSION_REFRESH_AFTER_SECONDS` o emitido antes de un cambio de
 * permisos de su usuario. Los internos del MCP duran 5 minutos y solo les afecta lo segundo.
 */
export const needsRefresh = (
  payload: { iat?: number | undefined; _id?: unknown },
  now = Date.now()
): boolean => {
  if (typeof payload.iat !== 'number') return false;
  if (now / 1000 - payload.iat > SESSION_REFRESH_AFTER_SECONDS) return true;
  const changedAt = sessionChanges.get(String(payload._id));
  // `<=`: `iat` va en segundos; un token del mismo segundo que el cambio también se renueva
  return changedAt !== undefined && payload.iat <= changedAt;
};

/**
 * Emite un token nuevo con los datos actuales del usuario en Mongo, de modo que los cambios de rol
 * o de permiso de IA se aplican sin volver a iniciar sesión. Devuelve `null` si el usuario ya no existe.
 */
export const refreshSessionToken = async (userId: unknown): Promise<string | null> => {
  const user = await User.findById(userId).lean();
  return user ? signSessionToken(user) : null;
};
