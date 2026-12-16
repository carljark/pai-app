import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { SetPasswordComponent } from './set-password.component';
import { AuthFacade } from '../../services/auth.facade';
import { LayoutService } from '../../../../services/layout.service';

describe('SetPasswordComponent', () => {
  let fixture: ComponentFixture<SetPasswordComponent>;
  let authFacadeMock: any;

  const root = () => fixture.nativeElement as HTMLElement;
  const render = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
  };
  const type = (index: number, value: string) => {
    const input = root().querySelectorAll('input')[index] as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const submit = async (password: string, confirm = password) => {
    type(0, password);
    type(1, confirm);
    (root().querySelector('.set-password__submit') as HTMLButtonElement).click();
    await render();
  };

  const create = async (kind: 'invite' | 'reset') => {
    fixture = TestBed.createComponent(SetPasswordComponent);
    fixture.componentRef.setInput('link', { kind, token: 'tok' });
    await render();
  };

  afterEach(() => window.history.replaceState(null, '', '/'));

  beforeEach(async () => {
    window.history.replaceState(null, '', '/?restablecer=tok');
    authFacadeMock = {
      currentUser: signal(null),
      completeAccess: vi.fn(() => of({})),
    };
    await TestBed.configureTestingModule({
      imports: [SetPasswordComponent],
      providers: [{ provide: AuthFacade, useValue: authFacadeMock }],
    }).compileComponents();
    TestBed.inject(LayoutService).language.set('castellano');
  });

  it('muestra la bienvenida en la invitación y «Nueva contraseña» en la recuperación', async () => {
    await create('invite');
    expect(root().textContent).toContain('Te damos la bienvenida a Plappin');
    await create('reset');
    expect(root().textContent).toContain('Nueva contraseña');
  });

  it('valida la longitud y que las contraseñas coincidan antes de enviar', async () => {
    await create('invite');
    await submit('corta');
    expect(root().textContent).toContain('al menos 8 caracteres');
    await submit('secreta123', 'otra12345');
    expect(root().textContent).toContain('no coinciden');
    expect(authFacadeMock.completeAccess).not.toHaveBeenCalled();
  });

  it('guarda la contraseña con el enlace y quita el token de la URL', async () => {
    await create('reset');
    await submit('secreta123');
    expect(authFacadeMock.completeAccess).toHaveBeenCalledWith('reset', 'tok', 'secreta123');
    expect(window.location.search).not.toContain('tok');
  });

  it('avisa si el enlace no vale o si falla el servidor, y permite reintentar', async () => {
    await create('invite');
    authFacadeMock.completeAccess.mockReturnValueOnce(throwError(() => ({ status: 400 })));
    await submit('secreta123');
    expect(root().textContent).toContain('no es válido o ha caducado');
    authFacadeMock.completeAccess.mockReturnValueOnce(throwError(() => ({ status: 500 })));
    await submit('secreta123');
    expect(fixture.componentInstance.error()).toBe('authSetPasswordError');
    expect(fixture.componentInstance.saving()).toBe(false);
  });

  it('no envía dos veces mientras guarda', async () => {
    await create('invite');
    fixture.componentInstance.saving.set(true);
    fixture.componentInstance.submit();
    expect(authFacadeMock.completeAccess).not.toHaveBeenCalled();
  });
});
