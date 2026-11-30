import { User } from '../models/auth.model';

/** Cabecera con la que el backend devuelve el token renovado (sesión deslizante). */
export const REFRESHED_TOKEN_HEADER = 'X-Refreshed-Token';

const ROLES = ['pending', 'teacher', 'admin'] as const;

/** Carga útil del JWT (sin verificar la firma: eso lo hace el backend), o `null` si no se puede leer. */
export function readTokenPayload(token: string): Record<string, unknown> | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const binary = atob(part.replace(/-/g, '+').replace(/_/g, '/'));
    // Decodificación UTF-8: los nombres pueden llevar tildes
    const json = new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
    const payload = JSON.parse(json);
    return payload && typeof payload === 'object' ? payload : null;
  } catch {
    return null;
  }
}

/** Instante de caducidad (ms) del JWT, o `null` si el token no se puede leer o no la indica. */
export function tokenExpiresAt(token: string): number | null {
  const exp = readTokenPayload(token)?.['exp'];
  return typeof exp === 'number' ? exp * 1000 : null;
}

/** Solo se da por caducado un token cuya fecha de caducidad se conoce; lo demás lo decide el backend. */
export function isTokenExpired(token: string, now = Date.now()): boolean {
  const expiresAt = tokenExpiresAt(token);
  return expiresAt !== null && expiresAt <= now;
}

/** Usuario que lleva el token de sesión, con el mismo criterio que la respuesta del login. */
export function tokenUser(token: string): User | null {
  const p = readTokenPayload(token);
  if (!p || typeof p['_id'] !== 'string') return null;
  const role = ROLES.find((r) => r === p['role']);
  return {
    _id: p['_id'],
    name: typeof p['name'] === 'string' ? p['name'] : '',
    email: typeof p['email'] === 'string' ? p['email'] : '',
    ...(role ? { role } : {}),
    canUseAi: p['canUseAi'] !== false,
  };
}
