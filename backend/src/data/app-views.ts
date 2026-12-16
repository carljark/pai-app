/**
 * Pantallas del frontend que se pueden recordar como la última del usuario
 * (`AppView` en `frontend/src/app/services/view-route.ts`, sin las de un solo uso).
 */
export const LAST_VIEWS = [
  'home',
  'generator',
  'history',
  'taller',
  'admin',
  'mapa',
  'personal',
  'feedback',
  'solicitudes'
] as const;

export type LastView = (typeof LAST_VIEWS)[number];

export const isLastView = (value: unknown): value is LastView =>
  typeof value === 'string' && (LAST_VIEWS as readonly string[]).includes(value);
