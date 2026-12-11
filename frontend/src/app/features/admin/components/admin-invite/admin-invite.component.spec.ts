import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AdminInviteComponent } from './admin-invite.component';
import { AdminFacade } from '../../services/admin.facade';
import { LayoutService } from '../../../../services/layout.service';

describe('AdminInviteComponent', () => {
  let fixture: ComponentFixture<AdminInviteComponent>;
  let component: AdminInviteComponent;
  let facade: any;

  const root = () => fixture.nativeElement as HTMLElement;
  const render = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
  };
  const fill = async (name: string, email: string, lang = 'es') => {
    const [nameInput, emailInput] = root().querySelectorAll('input');
    nameInput!.value = name;
    nameInput!.dispatchEvent(new Event('input'));
    emailInput!.value = email;
    emailInput!.dispatchEvent(new Event('input'));
    const select = root().querySelector('select') as HTMLSelectElement;
    select.value = lang;
    select.dispatchEvent(new Event('change'));
    await render();
  };
  const submit = async () => {
    (root().querySelector('button[type="submit"]') as HTMLButtonElement).click();
    await render();
  };

  afterEach(() => localStorage.removeItem('pai_lang'));

  beforeEach(async () => {
    facade = { lastInvite: signal(null), inviteUser: vi.fn(() => of({})) };
    await TestBed.configureTestingModule({
      imports: [AdminInviteComponent],
      providers: [{ provide: AdminFacade, useValue: facade }],
    }).compileComponents();
    TestBed.inject(LayoutService).language.set('castellano');
    fixture = TestBed.createComponent(AdminInviteComponent);
    component = fixture.componentInstance;
    await render();
  });

  it('invita con nombre, correo e idioma y vacía el formulario', async () => {
    await fill(' Ana ', ' ana@x.es ', 'ca');
    await submit();
    expect(facade.inviteUser).toHaveBeenCalledWith('Ana', 'ana@x.es', 'ca');
    expect(component.name()).toBe('');
    expect(component.email()).toBe('');
  });

  it('no invita sin nombre o correo, ni dos veces a la vez', () => {
    component.submit();
    component.name.set('Ana');
    component.email.set('a@x.es');
    component.sending.set(true);
    component.submit();
    expect(facade.inviteUser).not.toHaveBeenCalled();
  });

  it('muestra si el correo ya tiene cuenta u otro error', async () => {
    facade.inviteUser.mockReturnValueOnce(throwError(() => ({ status: 409 })));
    await fill('Ana', 'a@x.es');
    await submit();
    expect(root().querySelector('.admin-invite__error')?.textContent).toContain('ya tiene cuenta');
    facade.inviteUser.mockReturnValueOnce(throwError(() => ({ status: 500 })));
    await submit();
    expect(component.error()).toBe('adminInviteError');
  });

  it('muestra el resultado de la última invitación y copia el enlace', async () => {
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    facade.lastInvite.set({
      user: { email: 'a@x.es' },
      link: 'https://p/?invitacion=t',
      mailSent: true,
    });
    await render();
    expect(root().textContent).toContain('Invitación enviada por correo a a@x.es.');
    (root().querySelector('.admin-invite__link-row button') as HTMLButtonElement).click();
    await Promise.resolve();
    await render();
    expect(writeText).toHaveBeenCalledWith('https://p/?invitacion=t');
    expect(root().textContent).toContain('Copiado');

    facade.lastInvite.set({ user: { email: 'a@x.es' }, link: 'L', mailSent: false });
    await render();
    expect(component.resultText()).toContain('No se ha podido enviar el correo a a@x.es');
  });
});
