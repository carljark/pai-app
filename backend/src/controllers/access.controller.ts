import type { Request, Response } from 'express';
import { User } from '../models/User';
import { AccessLinkError, consumeAccessLink, type AccessPurpose } from '../services/access-link.service';
import { deliverAccessLink } from '../services/access-delivery';
import { mailLang } from '../services/access-mail';
import { AttemptLimiter } from '../services/attempt-limiter';
import { logActivity } from '../services/activity-log.service';
import { maskEmail, normalizeEmail, sessionResponse } from './auth.controller';

/** Peticiones de recuperación: 5 por correo y 5 por IP cada 15 minutos. */
export const recoveryLimiter = new AttemptLimiter(5, 15 * 60 * 1000);

const FORGOT_REPLY = { message: 'Si el correo está registrado, recibirás un enlace para elegir una contraseña nueva.' };

/**
 * `POST /api/auth/forgot-password`. Responde siempre lo mismo, exista o no la cuenta, para no
 * revelar qué correos están registrados; solo envía el correo si existe.
 */
export const forgotPassword = async (req: Request, res: Response) => {
  const email = normalizeEmail(req.body.email);
  if (!recoveryLimiter.allow(`ip:${req.ip}`) || !recoveryLimiter.allow(`email:${email}`)) {
    return res.status(429).json({ error: 'Demasiados intentos. Prueba de nuevo dentro de unos minutos.' });
  }
  try {
    const user = email ? await User.findOne({ email }) : null;
    if (user) {
      const { mailSent } = await deliverAccessLink(user, 'reset', mailLang(req.body.lang));
      await logActivity(req, 'PASSWORD_RESET_REQUESTED', { userId: user._id, details: { mailSent } });
      console.log(`[Auth] Recuperación de contraseña para ${maskEmail(email)} (correo enviado: ${mailSent}).`);
    }
    return res.json(FORGOT_REPLY);
  } catch (err) {
    return res.status(500).json({ error: 'Error al solicitar la recuperación' });
  }
};

const ACCESS_EVENTS: Record<AccessPurpose, string> = { reset: 'PASSWORD_RESET', invite: 'ACCEPT_INVITATION' };

/** Usa un enlace de un solo uso para fijar la contraseña y responde con la sesión iniciada. */
const completeAccess = (purpose: AccessPurpose) => async (req: Request, res: Response) => {
  try {
    const user = await consumeAccessLink(req.body.token, purpose, req.body.password);
    res.locals.actor = user;
    await logActivity(req, ACCESS_EVENTS[purpose], { userId: user._id });
    return res.json(sessionResponse(user));
  } catch (err) {
    if (err instanceof AccessLinkError) return res.status(400).json({ error: err.message });
    return res.status(500).json({ error: 'Error al guardar la contraseña' });
  }
};

/** `POST /api/auth/reset-password` y `POST /api/auth/accept-invitation`. */
export const resetPassword = completeAccess('reset');
export const acceptInvitation = completeAccess('invite');
