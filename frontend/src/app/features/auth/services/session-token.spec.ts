import { isTokenExpired, tokenExpiresAt } from './session-token';

/** JWT sin firma válida: el frontend solo lee la carga útil. */
const fakeJwt = (payload: object) => {
  const body = btoa(JSON.stringify(payload))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
  return `cabecera.${body}.firma`;
};

describe('session-token', () => {
  it('lee la caducidad del JWT en milisegundos', () => {
    expect(tokenExpiresAt(fakeJwt({ exp: 100 }))).toBe(100_000);
  });

  it('devuelve null si el token no se puede leer o no indica caducidad', () => {
    expect(tokenExpiresAt('sin-puntos')).toBeNull();
    expect(tokenExpiresAt('a.%%%.c')).toBeNull();
    expect(tokenExpiresAt(fakeJwt({ sub: 'x' }))).toBeNull();
  });

  it('solo da por caducado un token con caducidad pasada', () => {
    const now = 1_000_000;
    expect(isTokenExpired(fakeJwt({ exp: 999 }), now)).toBe(true);
    expect(isTokenExpired(fakeJwt({ exp: 1001 }), now)).toBe(false);
    expect(isTokenExpired('opaco', now)).toBe(false);
    expect(isTokenExpired(fakeJwt({ exp: Date.now() / 1000 + 60 }))).toBe(false);
  });
});
