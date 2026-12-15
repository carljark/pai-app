import type { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { User } from '../models/User';
import { signSessionToken, type SessionUser } from '../middlewares/session-token';
import { logActivity } from '../services/activity-log.service';

/** Los emails se guardan y se buscan en minúsculas y sin espacios (móviles y autocompletado). */
export const normalizeEmail = (email: unknown): string =>
  typeof email === 'string' ? email.trim().toLowerCase() : '';

/** Oculta el email en los logs: «an***@dominio.org». */
export const maskEmail =(email: string): string => email.replace(/^(.{0,2})[^@]*/, '$1***');

export const register = async (req: Request, res: Response) => {
  try {
    const { name, password } = req.body;
    const email = normalizeEmail(req.body.email);
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ error: 'El email ya está registrado' });
    }
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);
    const newUser = new User({ name, email, password: hashedPassword });
    await newUser.save();
    res.locals.actor = newUser;
    await logActivity(req, 'REGISTER', { userId: newUser._id });
    return res.json({ message: 'Usuario registrado correctamente' });
  } catch (err) {
    return res.status(500).json({ error: 'Error al registrar usuario' });
  }
};

const rejectLogin = async (req: Request, res: Response, email: string, reason: string) => {
  console.warn(`[Auth] Login fallido (${reason}): ${maskEmail(email)}`);
  await logActivity(req, 'LOGIN_FAILED', { details: { email, reason } });
  return res.status(400).json({ error: 'Credenciales inválidas' });
};

/** Respuesta de una sesión iniciada: token y datos públicos del usuario. */
export const sessionResponse = (user: SessionUser) => ({
  token: signSessionToken(user),
  user: {
    _id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    canUseAi: user.canUseAi !== false
  }
});

export const login = async (req: Request, res: Response) => {
  try {
    const email = normalizeEmail(req.body.email);
    const user = await User.findOne({ email });
    if (!user) return await rejectLogin(req, res, email, 'usuario inexistente');
    const validPassword = await bcrypt.compare(req.body.password ?? '', user.password);
    if (!validPassword) return await rejectLogin(req, res, email, 'contraseña incorrecta');
    res.locals.actor = user;
    await logActivity(req, 'LOGIN', { userId: user._id });
    return res.json(sessionResponse(user));
  } catch (err) {
    return res.status(500).json({ error: 'Error al iniciar sesión' });
  }
};
