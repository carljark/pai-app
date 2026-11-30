import { isTokenExpired, readTokenPayload, tokenExpiresAt, tokenUser } from './session-token';

/** JWT sin firma válida: el frontend solo lee la carga útil. */
const fakeJwt = (payload: object) => {
  const utf8 = String.fromCharCode(...new TextEncoder().encode(JSON.stringify(payload)));
  const body = btoa(utf8).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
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

  it('lee la carga útil con caracteres no ASCII y rechaza la que no es un objeto', () => {
    expect(readTokenPayload(fakeJwt({ name: 'Mª José Català' }))?.['name']).toBe('Mª José Català');
    expect(readTokenPayload(`a.${btoa('7')}.c`)).toBeNull();
  });

  it('extrae el usuario del token con el mismo criterio que el login', () => {
    expect(
      tokenUser(
        fakeJwt({ _id: 'u1', name: 'Àngela', email: 'a@b.c', role: 'admin', canUseAi: false }),
      ),
    ).toEqual({ _id: 'u1', name: 'Àngela', email: 'a@b.c', role: 'admin', canUseAi: false });
    expect(tokenUser(fakeJwt({ _id: 'u1', role: 'otro' }))).toEqual({
      _id: 'u1',
      name: '',
      email: '',
      canUseAi: true,
    });
    expect(tokenUser(fakeJwt({ name: 'sin id' }))).toBeNull();
    expect(tokenUser('opaco')).toBeNull();
  });
});
