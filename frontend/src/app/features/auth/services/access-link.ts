/** Tipo de enlace de un solo uso: invitación (primera contraseña) o recuperación (contraseña nueva). */
export type AccessLinkKind = 'invite' | 'reset';

export interface AccessLink {
  kind: AccessLinkKind;
  token: string;
}

/** Parámetro de la URL de cada tipo de enlace; el backend los genera igual. */
const PARAMS: Record<AccessLinkKind, string> = { invite: 'invitacion', reset: 'restablecer' };

/** Enlace de acceso de la URL actual (`?invitacion=…` o `?restablecer=…`), o `null`. */
export const readAccessLink = (search = window.location.search): AccessLink | null => {
  const params = new URLSearchParams(search);
  for (const kind of Object.keys(PARAMS) as AccessLinkKind[]) {
    const token = params.get(PARAMS[kind]);
    if (token) return { kind, token };
  }
  return null;
};

/**
 * Añade a `url` el parámetro del enlace de acceso de la URL actual, si lo hay. Lo usa la
 * normalización de la URL al arrancar para no perder el token antes de que se use.
 */
export const keepAccessLink = (url: string, search = window.location.search): string => {
  const link = readAccessLink(search);
  if (!link) return url;
  const param = `${PARAMS[link.kind]}=${encodeURIComponent(link.token)}`;
  return `${url}${url.includes('?') ? '&' : '?'}${param}`;
};

/** Quita el token de la barra de direcciones para que no quede en el historial ni se reutilice. */
export const clearAccessLinkFromUrl = (): void => {
  const url = new URL(window.location.href);
  Object.values(PARAMS).forEach((param) => url.searchParams.delete(param));
  window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
};
