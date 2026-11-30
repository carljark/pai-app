import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { vi } from 'vitest';
import { authInterceptor } from './auth.interceptor';
import { AuthFacade } from './features/auth/services/auth.facade';

describe('authInterceptor', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;
  let auth: {
    storeRefreshedToken: ReturnType<typeof vi.fn>;
    expireSession: ReturnType<typeof vi.fn>;
  };

  beforeEach(() => {
    localStorage.clear();
    auth = { storeRefreshedToken: vi.fn(), expireSession: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: AuthFacade, useValue: auth },
      ],
    });
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
    localStorage.clear();
  });

  const fail401 = (url: string) => {
    const onError = vi.fn();
    http.get(url).subscribe({ error: onError });
    httpMock.expectOne(url).flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(onError).toHaveBeenCalled();
  };

  it('añade el token si hay sesión y no lo añade si no la hay', () => {
    http.get('/api/a').subscribe();
    expect(httpMock.expectOne('/api/a').request.headers.has('Authorization')).toBe(false);
    localStorage.setItem('pai_token', 'tok');
    http.get('/api/b').subscribe();
    const req = httpMock.expectOne('/api/b');
    expect(req.request.headers.get('Authorization')).toBe('Bearer tok');
    req.flush({});
    expect(auth.storeRefreshedToken).not.toHaveBeenCalled();
  });

  it('guarda el token renovado que devuelve el backend', () => {
    localStorage.setItem('pai_token', 'viejo');
    http.get('/api/c').subscribe();
    httpMock.expectOne('/api/c').flush({}, { headers: { 'X-Refreshed-Token': 'nuevo' } });
    expect(auth.storeRefreshedToken).toHaveBeenCalledWith('nuevo');
  });

  it('cierra la sesión si el backend rechaza el token', () => {
    localStorage.setItem('pai_token', 'tok');
    fail401('/api/projects');
    expect(auth.expireSession).toHaveBeenCalledWith('expired');
  });

  it('distingue el 401 de una cuenta eliminada', () => {
    localStorage.setItem('pai_token', 'tok');
    http.get('/api/users/me/session').subscribe({ error: () => {} });
    httpMock
      .expectOne('/api/users/me/session')
      .flush({ code: 'ACCOUNT_DELETED' }, { status: 401, statusText: 'Unauthorized' });
    expect(auth.expireSession).toHaveBeenCalledWith('deleted');
  });

  it('no cierra la sesión por un 401 sin token, en el login o por otros errores', () => {
    fail401('/api/projects');
    localStorage.setItem('pai_token', 'tok');
    fail401('/api/auth/login');
    http.get('/api/x').subscribe({ error: () => {} });
    httpMock.expectOne('/api/x').flush({}, { status: 403, statusText: 'Forbidden' });
    expect(auth.expireSession).not.toHaveBeenCalled();
  });
});
