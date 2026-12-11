import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { AuthFacade } from './auth.facade';

const fakeJwt = (payload: object) =>
  `h.${btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(payload))))}.f`;
const expiredJwt = () => fakeJwt({ exp: Math.floor(Date.now() / 1000) - 60 });
const validJwt = () => fakeJwt({ exp: Math.floor(Date.now() / 1000) + 3600 });
const newFacade = () => TestBed.runInInjectionContext(() => new AuthFacade());

describe('AuthFacade', () => {
  let facade: AuthFacade;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [AuthFacade],
    });
    facade = TestBed.inject(AuthFacade);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  it('should initialize with currentUser as null if no localStorage', () => {
    expect(facade.currentUser()).toBeNull();
  });

  it('should load user from localStorage on init', () => {
    const user = { _id: '123', name: 'John', email: 'j@t.com', role: 'admin', canUseAi: true };
    localStorage.setItem('pai_user', JSON.stringify(user));

    TestBed.runInInjectionContext(() => {
      const newFacade = new AuthFacade();
      expect(newFacade.currentUser()).toEqual(user);
    });
  });

  it('login should post credentials and update state on success', () => {
    const mockRes = {
      token: 'fake-token',
      user: { _id: '1', name: 'John', email: 'j@t.com', role: 'admin', canUseAi: true },
    };
    const creds = { email: 'j@t.com', password: 'pw' };

    facade.login(creds).subscribe();

    const req = httpMock.expectOne('/api/auth/login');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(creds);
    req.flush(mockRes);

    expect(localStorage.getItem('pai_token')).toBe('fake-token');
    expect(localStorage.getItem('pai_user')).toBeTruthy();
    expect(facade.currentUser()).toEqual(mockRes.user);
  });

  it('login should handle response without token gracefully', () => {
    const mockRes = {
      user: { _id: '1', name: 'John', email: 'j@t.com', role: 'admin', canUseAi: true },
    };
    const creds = { email: 'j@t.com', password: 'pw' };

    facade.login(creds).subscribe();

    const req = httpMock.expectOne('/api/auth/login');
    req.flush(mockRes);

    expect(localStorage.getItem('pai_token')).toBeNull();
  });

  it('register should post data', () => {
    const mockRes = { token: 't', user: { _id: '1' } as any };
    const regData = { email: 'j@t.com', password: 'pw', name: 'John' };

    facade.register(regData).subscribe();

    const req = httpMock.expectOne('/api/auth/register');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(regData);
    req.flush(mockRes);
  });

  it('logout should clear localStorage and state', () => {
    localStorage.setItem('pai_token', 't');
    localStorage.setItem('pai_user', '{}');
    facade.currentUser.set({ _id: '1' } as any);

    facade.logout();

    expect(localStorage.getItem('pai_token')).toBeNull();
    expect(localStorage.getItem('pai_user')).toBeNull();
    expect(facade.currentUser()).toBeNull();
  });

  it('isAuthenticated should return true if token exists', () => {
    expect(facade.isAuthenticated()).toBe(false);
    localStorage.setItem('pai_token', 't');
    expect(facade.isAuthenticated()).toBe(true);
  });

  it('isAuthenticated rechaza un token caducado', () => {
    localStorage.setItem('pai_token', expiredJwt());
    expect(facade.isAuthenticated()).toBe(false);
    localStorage.setItem('pai_token', validJwt());
    expect(facade.isAuthenticated()).toBe(true);
  });

  it('al arrancar con un token caducado borra la sesión y avisa una sola vez', () => {
    localStorage.setItem('pai_token', expiredJwt());
    localStorage.setItem('pai_user', JSON.stringify({ _id: '1', name: 'Ana' }));
    const f = newFacade();
    expect(f.currentUser()).toBeNull();
    expect(localStorage.getItem('pai_token')).toBeNull();
    expect(localStorage.getItem('pai_user')).toBeNull();
    expect(f.consumeSessionEnd()).toBe('expired');
    expect(f.consumeSessionEnd()).toBeNull();
  });

  it('al arrancar con un token vigente conserva la sesión', () => {
    localStorage.setItem('pai_token', validJwt());
    localStorage.setItem('pai_user', JSON.stringify({ _id: '1', name: 'Ana' }));
    const f = newFacade();
    expect(f.currentUser()?.name).toBe('Ana');
    expect(f.consumeSessionEnd()).toBeNull();
  });

  it('storeRefreshedToken solo sustituye el token si sigue habiendo sesión', () => {
    facade.storeRefreshedToken('nuevo');
    expect(localStorage.getItem('pai_token')).toBeNull();
    localStorage.setItem('pai_token', 'viejo');
    facade.storeRefreshedToken('nuevo');
    expect(localStorage.getItem('pai_token')).toBe('nuevo');
  });

  it('expireSession cierra la sesión y deja el aviso; sin sesión no hace nada', () => {
    facade.expireSession();
    expect(facade.consumeSessionEnd()).toBeNull();
    localStorage.setItem('pai_token', 't');
    facade.currentUser.set({ _id: '1' } as any);
    facade.expireSession();
    expect(facade.currentUser()).toBeNull();
    expect(localStorage.getItem('pai_token')).toBeNull();
    expect(facade.consumeSessionEnd()).toBe('expired');
  });

  it('expireSession recuerda si la cuenta se ha eliminado', () => {
    localStorage.setItem('pai_token', 't');
    facade.expireSession('deleted');
    expect(facade.consumeSessionEnd()).toBe('deleted');
    expect(facade.consumeSessionEnd()).toBeNull();
  });

  it('un login correcto descarta el aviso de sesión caducada', () => {
    localStorage.setItem('pai_token', 't');
    facade.expireSession();
    facade.login({ email: 'a', password: 'b' }).subscribe();
    httpMock.expectOne('/api/auth/login').flush({ token: 'x', user: { _id: '1' } });
    expect(facade.consumeSessionEnd()).toBeNull();
  });

  it('storeRefreshedToken actualiza el usuario en pantalla si el token trae datos nuevos', () => {
    const before = {
      _id: 'u1',
      name: 'Ana',
      email: 'a@t.com',
      role: 'teacher',
      canUseAi: true,
    } as const;
    localStorage.setItem('pai_token', 'viejo');
    facade.currentUser.set({ ...before });

    facade.storeRefreshedToken(fakeJwt({ ...before, role: 'admin', canUseAi: false }));
    expect(facade.currentUser()).toEqual({ ...before, role: 'admin', canUseAi: false });
    expect(JSON.parse(localStorage.getItem('pai_user')!).role).toBe('admin');
  });

  it('storeRefreshedToken no toca el usuario si el token trae los mismos datos', () => {
    const user = {
      _id: 'u1',
      name: 'Ana',
      email: 'a@t.com',
      role: 'teacher',
      canUseAi: true,
    } as const;
    localStorage.setItem('pai_token', 'viejo');
    facade.currentUser.set({ ...user });
    const current = facade.currentUser();

    facade.storeRefreshedToken(fakeJwt(user));
    expect(facade.currentUser()).toBe(current);
    expect(localStorage.getItem('pai_user')).toBeNull();

    facade.currentUser.set({
      id: 'u1',
      name: 'Ana',
      email: 'a@t.com',
      role: 'teacher',
      canUseAi: true,
    });
    const legacy = facade.currentUser();
    facade.storeRefreshedToken(fakeJwt(user));
    expect(facade.currentUser()).toBe(legacy);
  });

  it('syncSession pide la sesión al backend y tolera errores', () => {
    facade.syncSession();
    httpMock.expectOne('/api/users/me/session').flush({});
    facade.syncSession();
    httpMock
      .expectOne('/api/users/me/session')
      .flush({}, { status: 401, statusText: 'Unauthorized' });
  });

  it('forgotPassword pide el enlace con el correo y el idioma', () => {
    facade.forgotPassword('a@x.es', 'ca').subscribe();
    const req = httpMock.expectOne('/api/auth/forgot-password');
    expect(req.request.body).toEqual({ email: 'a@x.es', lang: 'ca' });
    req.flush({});
  });

  it('completeAccess usa el endpoint de cada enlace e inicia la sesión', () => {
    const user = { _id: '1', name: 'Ana', email: 'a@x.es', role: 'teacher', canUseAi: true };
    facade.completeAccess('invite', 'tok', 'secreta123').subscribe();
    const req = httpMock.expectOne('/api/auth/accept-invitation');
    expect(req.request.body).toEqual({ token: 'tok', password: 'secreta123' });
    req.flush({ token: 'session', user });
    expect(localStorage.getItem('pai_token')).toBe('session');
    expect(facade.currentUser()).toEqual(user);

    facade.completeAccess('reset', 'tok', 'secreta123').subscribe();
    httpMock.expectOne('/api/auth/reset-password').flush({ token: '', user });
    expect(localStorage.getItem('pai_token')).toBe('session');
  });

  it('al abrir un enlace de acceso cierra la sesión que hubiera en el navegador', () => {
    localStorage.setItem('pai_token', validJwt());
    localStorage.setItem('pai_user', JSON.stringify({ _id: '9', name: 'Admin', email: 'a@p.org' }));
    window.history.replaceState(null, '', '/?invitacion=tok');
    const fresh = newFacade();
    expect(fresh.currentUser()).toBeNull();
    expect(localStorage.getItem('pai_token')).toBeNull();
    window.history.replaceState(null, '', '/');
  });
});
