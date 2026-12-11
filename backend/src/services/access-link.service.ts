import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { User } from '../models/User';
import { publicUrl } from '../mcp/oauth/oauth-config';

/**
 * Enlaces de un solo uso para entrar sin contraseña: la invitación (elegir la primera contraseña)
 * y la recuperación (elegir una nueva). En la base de datos solo se guarda el SHA-256 del token.
 */
export type AccessPurpose = 'invite' | 'reset';

export const ACCESS_LINK_TTL_MS: Record<AccessPurpose, number> = {
  invite: 7 * 24 * 60 * 60 * 1000,
  reset: 60 * 60 * 1000
};

/** Parámetro de la URL que abre la pantalla de «Elige tu contraseña» en el frontend. */
const QUERY_PARAM: Record<AccessPurpose, string> = { invite: 'invitacion', reset: 'restablecer' };

export const MIN_PASSWORD_LENGTH = 8;

export class AccessLinkError extends Error {}

const hashToken = (token: string): string => crypto.createHash('sha256').update(token).digest('hex');

/** Contraseña aleatoria que nadie conoce, para cuentas invitadas que aún no han elegido la suya. */
export const unusablePassword = (): Promise<string> => bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);

/** Crea un enlace nuevo para el usuario (el anterior deja de valer) y devuelve su URL. */
export const issueAccessLink = async (userId: unknown, purpose: AccessPurpose, now = Date.now()): Promise<string> => {
  const token = crypto.randomBytes(32).toString('hex');
  await User.updateOne({ _id: userId }, {
    $set: {
      accessTokenHash: hashToken(token),
      accessTokenPurpose: purpose,
      accessTokenExpires: new Date(now + ACCESS_LINK_TTL_MS[purpose])
    }
  });
  const url = publicUrl();
  url.searchParams.set(QUERY_PARAM[purpose], token);
  return url.toString();
};

/**
 * Usa el enlace: guarda la contraseña, invalida el token y devuelve el usuario. Lanza
 * `AccessLinkError` si la contraseña es corta o el enlace no existe, es de otro tipo o caducó.
 */
export const consumeAccessLink = async (token: unknown, purpose: AccessPurpose, password: unknown) => {
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    throw new AccessLinkError('La contraseña debe tener al menos 8 caracteres');
  }
  const user = typeof token === 'string' && token
    ? await User.findOneAndUpdate(
      { accessTokenHash: hashToken(token), accessTokenPurpose: purpose, accessTokenExpires: { $gt: new Date() } },
      {
        $set: { password: await bcrypt.hash(password, 10), invitePending: false },
        $unset: { accessTokenHash: '', accessTokenPurpose: '', accessTokenExpires: '' }
      },
      { returnDocument: 'after' }
    )
    : null;
  if (!user) throw new AccessLinkError('El enlace no es válido o ha caducado');
  return user;
};
