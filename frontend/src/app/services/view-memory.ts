import type { User } from '../features/auth/models/auth.model';
import { type AppView, TRANSIENT_VIEWS, isAppView } from './view-route';

/** Clave antigua, compartida por todos los usuarios del navegador; se migra y se borra. */
const LEGACY_KEY = 'pai_view';
const KEY_PREFIX = 'pai_view:';

/** Clave de la última pantalla de un usuario (`null` sin sesión). */
export function userViewKey(user: User | null): string | null {
  const id = user?._id ?? user?.id;
  return id ? KEY_PREFIX + id : null;
}

/** La administración solo la ve un administrador; el resto de pantallas, cualquier usuario. */
export function canOpenView(view: AppView, user: User | null): boolean {
  return view !== 'admin' || user?.role === 'admin';
}

/**
 * Última pantalla guardada de ese usuario, si puede abrirla. La primera vez adopta la clave
 * antigua (era de la sesión que seguía abierta), que se borra para que no la herede nadie más.
 */
export function readSavedView(user: User | null): AppView | null {
  const legacy = localStorage.getItem(LEGACY_KEY);
  localStorage.removeItem(LEGACY_KEY);
  const key = userViewKey(user);
  if (!key) return null;
  const saved = localStorage.getItem(key) ?? legacy;
  if (!isAppView(saved) || TRANSIENT_VIEWS.includes(saved)) return null;
  return canOpenView(saved, user) ? saved : null;
}

/** Recuerda la pantalla como la última del usuario (las de un solo uso no se recuerdan). */
export function saveView(user: User | null, view: AppView): void {
  const key = userViewKey(user);
  if (key && !TRANSIENT_VIEWS.includes(view)) localStorage.setItem(key, view);
}
