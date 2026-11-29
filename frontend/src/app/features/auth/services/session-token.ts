/** Cabecera con la que el backend devuelve el token renovado (sesión deslizante). */
export const REFRESHED_TOKEN_HEADER = 'X-Refreshed-Token';

/** Instante de caducidad (ms) del JWT, o `null` si el token no se puede leer o no la indica. */
export function tokenExpiresAt(token: string): number | null {
  try {
    const part = token.split('.')[1];
    if (!part) return null;
    const payload = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

/** Solo se da por caducado un token cuya fecha de caducidad se conoce; lo demás lo decide el backend. */
export function isTokenExpired(token: string, now = Date.now()): boolean {
  const expiresAt = tokenExpiresAt(token);
  return expiresAt !== null && expiresAt <= now;
}
