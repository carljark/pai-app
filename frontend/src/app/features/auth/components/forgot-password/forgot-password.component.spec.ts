import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ForgotPasswordComponent } from './forgot-password.component';
import { AuthFacade } from '../../services/auth.facade';
import { LayoutService } from '../../../../services/layout.service';

describe('ForgotPasswordComponent', () => {
  let fixture: ComponentFixture<ForgotPasswordComponent>;
  let authFacadeMock: any;
  let layout: LayoutService;

  const root = () => fixture.nativeElement as HTMLElement;
  const render = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
  };
  const send = async (email: string) => {
    const input = root().querySelector('input') as HTMLInputElement;
    input.value = email;
    input.dispatchEvent(new Event('input'));
    await render();
    (root().querySelector('.forgot-password__submit') as HTMLButtonElement).click();
    await render();
  };

  beforeEach(async () => {
    authFacadeMock = {
      currentUser: signal(null),
      forgotPassword: vi.fn(() => of({})),
    };
    await TestBed.configureTestingModule({
      imports: [ForgotPasswordComponent],
      providers: [{ provide: AuthFacade, useValue: authFacadeMock }],
    }).compileComponents();
    layout = TestBed.inject(LayoutService);
    layout.language.set('castellano');
    fixture = TestBed.createComponent(ForgotPasswordComponent);
    await render();
  });

  it('pide el enlace en el idioma de la interfaz y confirma el envío', async () => {
    await send(' ana@x.es ');
    expect(authFacadeMock.forgotPassword).toHaveBeenCalledWith('ana@x.es', 'es');
    expect(root().querySelector('.forgot-password__message--success')?.textContent).toContain(
      'recibirás un enlace',
    );
    layout.language.set('catalan');
    await send('ana@x.es');
    expect(authFacadeMock.forgotPassword).toHaveBeenLastCalledWith('ana@x.es', 'ca');
  });

  it('distingue el exceso de intentos de otros errores', async () => {
    authFacadeMock.forgotPassword.mockReturnValueOnce(throwError(() => ({ status: 429 })));
    await send('ana@x.es');
    expect(fixture.componentInstance.message()).toBe('authForgotTooMany');
    expect(root().querySelector('.forgot-password__message--error')).not.toBeNull();
    authFacadeMock.forgotPassword.mockReturnValueOnce(throwError(() => ({ status: 500 })));
    await send('ana@x.es');
    expect(fixture.componentInstance.message()).toBe('authForgotError');
  });

  it('no envía sin correo ni mientras envía, y vuelve al login', async () => {
    fixture.componentInstance.submit();
    fixture.componentInstance.email.set('a@x.es');
    fixture.componentInstance.sending.set(true);
    fixture.componentInstance.submit();
    expect(authFacadeMock.forgotPassword).not.toHaveBeenCalled();
    const back = vi.fn();
    fixture.componentInstance.back.subscribe(back);
    (root().querySelector('.forgot-password__back') as HTMLButtonElement).click();
    expect(back).toHaveBeenCalled();
  });
});
