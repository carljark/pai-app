import type { Request, Response } from 'express';
import { User } from '../models/User';
import { unusablePassword } from '../services/access-link.service';
import { deliverAccessLink } from '../services/access-delivery';
import { mailLang } from '../services/access-mail';
import { normalizeEmail } from './auth.controller';
import { logActivity } from '../services/activity-log.service';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const publicUser = (user: any) => ({
  _id: user._id, name: user.name, email: user.email, role: user.role,
  canUseAi: user.canUseAi !== false, invitePending: user.invitePending === true, createdAt: user.createdAt
});

const validInvite = (name: string, email: string): string | null => {
  if (!name) return 'El nombre es obligatorio';
  if (!EMAIL_PATTERN.test(email)) return 'El correo no es válido';
  return null;
};

/**
 * `POST /api/admin/users/invite`: crea la cuenta (docente aprobado, sin contraseña utilizable) y
 * envía el enlace de invitación. Devuelve también el enlace para copiarlo si el correo no llega.
 */
export const inviteUser = async (req: Request, res: Response) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    const email = normalizeEmail(req.body.email);
    const invalid = validInvite(name, email);
    if (invalid) return res.status(400).json({ error: invalid });
    if (await User.exists({ email })) return res.status(409).json({ error: 'El email ya está registrado' });
    const user = await User.create({ name, email, password: await unusablePassword(), role: 'teacher', invitePending: true });
    const delivery = await deliverAccessLink(user, 'invite', mailLang(req.body.lang));
    await logActivity(req, 'ADMIN_INVITE_USER', { details: { targetUserId: String(user._id), targetEmail: email, mailSent: delivery.mailSent } });
    return res.status(201).json({ user: publicUser(user), ...delivery });
  } catch (err) {
    return res.status(500).json({ error: 'Error al invitar al usuario' });
  }
};

/** `POST /api/admin/users/:id/invite`: enlace nuevo para un invitado pendiente; el anterior deja de valer. */
export const resendInvitation = async (req: Request, res: Response) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });
    if (!user.invitePending) return res.status(409).json({ error: 'El usuario ya ha aceptado la invitación' });
    const delivery = await deliverAccessLink(user, 'invite', mailLang(req.body?.lang));
    await logActivity(req, 'ADMIN_RESEND_INVITATION', { details: { targetUserId: String(user._id), mailSent: delivery.mailSent } });
    return res.json({ user: publicUser(user), ...delivery });
  } catch (err) {
    return res.status(500).json({ error: 'Error al reenviar la invitación' });
  }
};
