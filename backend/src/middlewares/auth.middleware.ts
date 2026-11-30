import jwt from 'jsonwebtoken';
import type { JwtPayload } from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { JWT_SECRET, REFRESHED_TOKEN_HEADER, needsRefresh, refreshSessionToken } from './session-token';

export { JWT_SECRET } from './session-token';

/** Código del 401 cuando la cuenta de la sesión se ha eliminado. */
export const ACCOUNT_DELETED_CODE = 'ACCOUNT_DELETED';

export interface AuthRequest extends Request {
  user?: any;
}

const verifyToken = (token: string): JwtPayload | null => {
  try {
    const verified = jwt.verify(token, JWT_SECRET);
    return typeof verified === 'string' ? null : verified;
  } catch {
    return null;
  }
};

/**
 * Sesión deslizante: si el token tiene más de un día, se emite otro con los datos actuales del
 * usuario y se devuelve en la cabecera. Devuelve `false` si el usuario ya no existe.
 */
const slideSession = async (req: AuthRequest, res: Response, payload: JwtPayload): Promise<boolean> => {
  if (!needsRefresh(payload)) return true;
  const refreshed = await refreshSessionToken(payload._id).catch(() => undefined);
  if (refreshed === undefined) return true; // Fallo de Mongo: se sigue con el token actual
  if (refreshed === null) return false;
  req.user = jwt.decode(refreshed);
  res.setHeader(REFRESHED_TOKEN_HEADER, refreshed);
  return true;
};

export const authMiddleware = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  if (req.path.startsWith('/auth')) {
    return next();
  }

  const token = req.headers.authorization?.split(' ')[1] || req.query.token as string;
  if (!token) {
    res.status(401).json({ error: 'Acceso denegado. Token no proporcionado.' });
    return;
  }

  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Sesión caducada o token inválido' });
    return;
  }
  req.user = payload;
  if (!(await slideSession(req, res, payload))) {
    // El código permite al frontend avisar de que la cuenta se ha eliminado, no de que caducó
    res.status(401).json({ error: 'El usuario de la sesión ya no existe', code: ACCOUNT_DELETED_CODE });
    return;
  }
  next();
};

export const requireAdmin = (req: AuthRequest, res: Response, next: NextFunction): void => {
  if (req.user?.role !== 'admin') {
    res.status(403).json({ error: 'Requiere permisos de administrador' });
    return;
  }
  next();
};

export const requireApproved = (req: AuthRequest, res: Response, next: NextFunction): void => {
  if (req.user?.role === 'pending') {
    res.status(403).json({ error: 'Tu cuenta está pendiente de aprobación por un administrador.' });
    return;
  }
  next();
};

export const requireAiAccess = (req: AuthRequest, res: Response, next: NextFunction): void => {
  if (req.user?.role !== 'admin' && !req.user?.canUseAi) {
    res.status(403).json({ error: 'No tienes permisos para usar las funciones de IA. Solicítalos a un administrador.' });
    return;
  }
  next();
};
