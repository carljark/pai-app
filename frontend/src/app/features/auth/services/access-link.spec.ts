import { clearAccessLinkFromUrl, keepAccessLink, readAccessLink } from './access-link';

describe('access-link', () => {
  afterEach(() => window.history.replaceState(null, '', '/'));

  it('lee el enlace de invitación o de recuperación de la URL', () => {
    expect(readAccessLink('?invitacion=abc')).toEqual({ kind: 'invite', token: 'abc' });
    expect(readAccessLink('?restablecer=xyz&otro=1')).toEqual({ kind: 'reset', token: 'xyz' });
    expect(readAccessLink('?invitacion=')).toBeNull();
    expect(readAccessLink('')).toBeNull();
  });

  it('keepAccessLink conserva el token al reescribir la URL', () => {
    expect(keepAccessLink('/?view=home', '?invitacion=a%2Bb')).toBe('/?view=home&invitacion=a%2Bb');
    expect(keepAccessLink('/', '?restablecer=x')).toBe('/?restablecer=x');
    expect(keepAccessLink('/?view=home', '?otro=1')).toBe('/?view=home');
  });

  it('usa la URL actual por defecto y quita solo el token al limpiarla', () => {
    window.history.replaceState(null, '', '/?restablecer=xyz&vista=home#top');
    expect(readAccessLink()).toEqual({ kind: 'reset', token: 'xyz' });
    clearAccessLinkFromUrl();
    expect(window.location.search).toBe('?vista=home');
    expect(window.location.hash).toBe('#top');
    expect(readAccessLink()).toBeNull();
  });
});
