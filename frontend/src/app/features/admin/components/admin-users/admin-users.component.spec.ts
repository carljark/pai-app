import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { AdminUsersComponent } from './admin-users.component';
import { AdminFacade } from '../../services/admin.facade';
import { AppFacade } from '../../../../app.facade';
import { LayoutService } from '../../../../services/layout.service';

const USERS = [
  { _id: '1', name: 'Pendiente', email: 'p@test.com', role: 'pending', canUseAi: false },
  { _id: '2', name: 'Profe', email: 't@test.com', role: 'teacher', canUseAi: true },
  { _id: '3', name: 'Jefa', email: 'a@test.com', role: 'admin', canUseAi: false },
  {
    _id: '4',
    name: 'Invitada',
    email: 'i@test.com',
    role: 'teacher',
    canUseAi: true,
    invitePending: true,
  },
];

describe('AdminUsersComponent', () => {
  let fixture: ComponentFixture<AdminUsersComponent>;
  let component: AdminUsersComponent;
  let facade: any;
  let app: any;
  const el = () => fixture.nativeElement as HTMLElement;
  const clickText = (text: string, index = 0) => {
    const buttons = [...el().querySelectorAll('button')].filter((b) =>
      b.textContent!.includes(text),
    );
    buttons[index]!.click();
  };

  // LayoutService guarda el idioma en localStorage: no debe pasar a otros archivos de tests
  afterEach(() => localStorage.removeItem('pai_lang'));

  beforeEach(async () => {
    localStorage.removeItem('pai_lang');
    facade = {
      users: signal(USERS.map((u) => ({ ...u, createdAt: new Date() }))),
      loadUsers: vi.fn(),
      updateUserRole: vi.fn().mockReturnValue(of({})),
      updateUserAi: vi.fn().mockReturnValue(of({})),
      deleteUser: vi.fn().mockReturnValue(of({})),
      lastInvite: signal(null),
      inviteUser: vi.fn().mockReturnValue(of({})),
      resendInvitation: vi.fn().mockReturnValue(of({})),
    };
    app = {
      showConfirmModal: signal(false),
      confirmTitle: signal(''),
      confirmMessage: signal(''),
      confirmAction: signal(() => {}),
      showErrorModal: signal(false),
      errorTitle: signal(''),
      errorMessage: signal(''),
    };
    await TestBed.configureTestingModule({
      imports: [AdminUsersComponent],
      providers: [
        { provide: AdminFacade, useValue: facade },
        { provide: AppFacade, useValue: app },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AdminUsersComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('lista los usuarios con su rol traducido y recarga la lista', () => {
    expect(facade.loadUsers).toHaveBeenCalledTimes(1);
    expect(el().textContent).toContain('Pendiente');
    expect(el().textContent).toContain('Profesor');
    expect(el().textContent).toContain('Administrador');
    expect(el().querySelector('.admin-users__role--admin')).toBeTruthy();
    clickText('Refrescar lista');
    expect(facade.loadUsers).toHaveBeenCalledTimes(2);
  });

  it('aprueba, cambia el rol y el permiso de IA desde los botones', () => {
    clickText('Aprobar (profesor)');
    expect(facade.updateUserRole).toHaveBeenCalledWith('1', 'teacher');
    clickText('Hacer admin');
    expect(facade.updateUserRole).toHaveBeenCalledWith('2', 'admin');
    clickText('Hacer profesor');
    expect(facade.updateUserRole).toHaveBeenCalledWith('3', 'teacher');
    clickText('Activar IA');
    expect(facade.updateUserAi).toHaveBeenCalledWith('1', true);
    clickText('Desactivar IA');
    expect(facade.updateUserAi).toHaveBeenCalledWith('2', false);
  });

  it('eliminar un usuario pide confirmación y borra solo al confirmar', () => {
    clickText('Eliminar', 1);
    expect(app.showConfirmModal()).toBe(true);
    expect(app.confirmTitle()).toBe('Eliminar usuario');
    expect(app.confirmMessage()).toContain('Profe (t@test.com)');
    expect(facade.deleteUser).not.toHaveBeenCalled();
    app.confirmAction()();
    expect(facade.deleteUser).toHaveBeenCalledWith('2');
    expect(app.showConfirmModal()).toBe(false);
  });

  it('si falla el borrado muestra el error del servidor o uno genérico', () => {
    facade.deleteUser.mockReturnValue(throwError(() => ({ error: { error: 'No puedes' } })));
    component.deleteUser(USERS[0]!);
    app.confirmAction()();
    expect(app.showConfirmModal()).toBe(false);
    expect(app.showErrorModal()).toBe(true);
    expect(app.errorMessage()).toBe('No puedes');
    facade.deleteUser.mockReturnValue(throwError(() => ({})));
    component.deleteUser(USERS[0]!);
    app.confirmAction()();
    expect(app.errorMessage()).toBe('No se ha podido eliminar el usuario');
  });

  it('se traduce al catalán y deja tal cual un rol desconocido', () => {
    TestBed.inject(LayoutService).language.set('catalan');
    fixture.detectChanges();
    expect(el().textContent).toContain('Usuaris registrats');
    expect(el().textContent).toContain('Fer admin');
    expect(el().textContent).toContain('Professor');
    expect(component.roleLabel('otro')).toBe('otro');
  });

  it('marca las invitaciones pendientes y las reenvía en el idioma de la interfaz', () => {
    expect(el().querySelectorAll('.admin-users__invite-pending')).toHaveLength(1);
    expect(el().querySelector('app-admin-invite')).toBeTruthy();
    clickText('Reenviar invitación');
    expect(facade.resendInvitation).toHaveBeenCalledWith('4', 'es');
    TestBed.inject(LayoutService).language.set('catalan');
    fixture.detectChanges();
    facade.resendInvitation.mockReturnValue(throwError(() => ({ status: 500 })));
    clickText('Reenviar la invitació');
    expect(facade.resendInvitation).toHaveBeenLastCalledWith('4', 'ca');
    expect(app.showErrorModal()).toBe(true);
    expect(app.errorMessage()).toBe("No s'ha pogut crear la invitació.");
  });
});
