import jwt from 'jsonwebtoken';
import { User } from '../models/User';

export const JWT_SECRET = process.env.JWT_SECRET || 'pai_super_secret_key_2026';

/** Vida del token de sesión web. Con la sesión deslizante, solo caduca tras este tiempo sin uso. */
export const SESSION_TTL = '7d';
/** Antigüedad a partir de la cual una petición autenticada recibe un token nuevo. */
export const SESSION_REFRESH_AFTER_SECONDS = 24 * 60 * 60;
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

/** Un token emitido hace más de un día se renueva (los internos del MCP duran minutos y nunca llegan). */
export const needsRefresh = (payload: { iat?: number | undefined }, now = Date.now()): boolean =>
  typeof payload.iat === 'number' && now / 1000 - payload.iat > SESSION_REFRESH_AFTER_SECONDS;

/**
 * Emite un token nuevo con los datos actuales del usuario en Mongo, de modo que los cambios de rol
 * o de permiso de IA se aplican sin volver a iniciar sesión. Devuelve `null` si el usuario ya no existe.
 */
export const refreshSessionToken = async (userId: unknown): Promise<string | null> => {
  const user = await User.findById(userId).lean();
  return user ? signSessionToken(user) : null;
};
