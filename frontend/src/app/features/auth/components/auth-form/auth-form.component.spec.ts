import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AuthFormComponent } from './auth-form.component';
import { AuthFacade } from '../../services/auth.facade';
import { LayoutService } from '../../../../services/layout.service';

describe('AuthFormComponent', () => {
  let component: AuthFormComponent;
  let fixture: ComponentFixture<AuthFormComponent>;
  let layout: LayoutService;
  let authFacadeMock: any;

  const root = () => fixture.nativeElement as HTMLElement;
  const text = () => root().textContent ?? '';
  const render = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
  };
  const click = async (selector: string, index = 0) => {
    (root().querySelectorAll(selector)[index] as HTMLElement).click();
    await render();
  };
  const type = (selector: string, value: string) => {
    const input = root().querySelector(selector) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };

  beforeEach(async () => {
    localStorage.clear();
    // La URL de jsdom persiste entre tests: sin enlace de acceso salvo que el test lo ponga
    window.history.replaceState(null, '', '/');
    authFacadeMock = {
      currentUser: signal(null),
      login: vi.fn(() => of({})),
      register: vi.fn(() => of({})),
      consumeSessionEnd: vi.fn(() => null),
    };
    await TestBed.configureTestingModule({
      imports: [AuthFormComponent],
      providers: [{ provide: AuthFacade, useValue: authFacadeMock }],
    }).compileComponents();
    layout = TestBed.inject(LayoutService);
    layout.language.set('castellano');
    fixture = TestBed.createComponent(AuthFormComponent);
    component = fixture.componentInstance;
    await render();
  });

  afterEach(() => localStorage.clear());

  it('muestra el login en castellano por defecto', () => {
    expect(component.authMode()).toBe('login');
    expect(text()).toContain('Inicia sesión para continuar');
    expect(root().querySelector('input[type="email"]')?.getAttribute('placeholder')).toBe(
      'Correo electrónico',
    );
    expect(root().querySelector('.auth-form__submit')?.textContent).toContain('Entrar');
  });

  it('cambia el formulario al catalán con el selector de idioma', async () => {
    await click('.auth-form__language', 1);
    expect(layout.language()).toBe('catalan');
    expect(text()).toContain('Inicia sessió per continuar');
    expect(root().querySelector('input[type="password"]')?.getAttribute('placeholder')).toBe(
      'Contrasenya',
    );
    expect(root().querySelector('.auth-form__language--active')?.textContent).toContain('Català');
    await click('.auth-form__toggle');
    expect(text()).toContain('Crea un compte');
    expect(text()).toContain('Ja tens compte? Inicia sessió');
    await click('.auth-form__language', 0);
    expect(text()).toContain('Crea una cuenta');
  });

  it('envía el login con el formulario y traduce las credenciales incorrectas', async () => {
    type('input[type="email"]', 'ana@test.com');
    type('input[type="password"]', 'secreta');
    authFacadeMock.login.mockReturnValue(throwError(() => ({ status: 400 })));
    await click('.auth-form__submit');
    expect(authFacadeMock.login).toHaveBeenCalledWith({
      email: 'ana@test.com',
      password: 'secreta',
    });
    expect(text()).toContain('Correo electrónico o contraseña incorrectos');
    layout.language.set('catalan');
    await render();
    expect(text()).toContain('Correu electrònic o contrasenya incorrectes');
  });

  it('muestra un error genérico si el login falla por otro motivo', () => {
    authFacadeMock.login.mockReturnValue(throwError(() => ({ status: 500 })));
    component.login();
    expect(component.authError()).toBe('authLoginError');
  });

  it('registra al usuario y vuelve al login con el mensaje de éxito', async () => {
    await click('.auth-form__toggle');
    type('input[type="text"]', 'Ana');
    type('input[type="email"]', 'ana@test.com');
    type('input[type="password"]', 'secreta');
    await click('.auth-form__submit');
    expect(authFacadeMock.register).toHaveBeenCalledWith({
      name: 'Ana',
      email: 'ana@test.com',
      password: 'secreta',
    });
    expect(component.authMode()).toBe('login');
    expect(text()).toContain('Registro completado');
  });

  it('traduce los errores de registro', () => {
    authFacadeMock.register.mockReturnValue(throwError(() => ({ status: 400 })));
    component.register();
    expect(component.authError()).toBe('authEmailTaken');
    authFacadeMock.register.mockReturnValue(throwError(() => ({ status: 500 })));
    component.register();
    expect(component.authError()).toBe('authRegisterError');
  });

  it('avisa de que la sesión ha caducado, en el idioma elegido', async () => {
    authFacadeMock.consumeSessionEnd.mockReturnValue('expired');
    layout.language.set('catalan');
    fixture = TestBed.createComponent(AuthFormComponent);
    await render();
    expect(fixture.componentInstance.authError()).toBe('authSessionExpired');
    expect(text()).toContain('La teva sessió ha caducat');
  });

  it('avisa de que la cuenta se ha eliminado', async () => {
    authFacadeMock.consumeSessionEnd.mockReturnValue('deleted');
    fixture = TestBed.createComponent(AuthFormComponent);
    await render();
    expect(fixture.componentInstance.authError()).toBe('authAccountDeleted');
    expect(text()).toContain('Tu cuenta se ha eliminado');
  });

  it('al cambiar entre login y registro descarta los mensajes anteriores', async () => {
    component.authError.set('authSessionExpired');
    component.successMessage.set('authRegisterSuccess');
    await render();
    await click('.auth-form__toggle');
    expect(component.authMode()).toBe('register');
    expect(root().querySelector('.auth-form__message')).toBeNull();
    expect(root().querySelector('.auth-form__forgot')).toBeNull();
  });

  it('«¿Has olvidado la contraseña?» abre la recuperación y se puede volver al login', async () => {
    await click('.auth-form__forgot');
    expect(component.authMode()).toBe('forgot');
    expect(root().querySelector('app-forgot-password')).not.toBeNull();
    await click('.forgot-password__back');
    expect(component.authMode()).toBe('login');
    expect(root().querySelector('.auth-form__submit')).not.toBeNull();
  });

  it('con un enlace de invitación en la URL muestra «Elige tu contraseña»', async () => {
    window.history.replaceState(null, '', '/?invitacion=abc');
    fixture = TestBed.createComponent(AuthFormComponent);
    await render();
    expect(fixture.componentInstance.accessLink()).toEqual({ kind: 'invite', token: 'abc' });
    expect(text()).toContain('Te damos la bienvenida a Plappin');
    await click('.set-password__back');
    expect(fixture.componentInstance.accessLink()).toBeNull();
    expect(window.location.search).not.toContain('invitacion');
    expect(root().querySelector('.auth-form__submit')).not.toBeNull();
  });
});
