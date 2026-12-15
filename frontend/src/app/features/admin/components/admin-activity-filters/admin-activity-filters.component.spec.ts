import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AdminActivityFiltersComponent } from './admin-activity-filters.component';
import { AdminFacade } from '../../services/admin.facade';
import { LayoutService } from '../../../../services/layout.service';
import { AuditFilters, EMPTY_AUDIT_FILTERS } from '../../models/audit.model';

const USERS = [{ _id: 'u1', name: 'Ana', email: 'ana@test.com' }];

describe('AdminActivityFiltersComponent', () => {
  let fixture: ComponentFixture<AdminActivityFiltersComponent>;
  let admin: { users: ReturnType<typeof signal<any[]>>; loadUsers: ReturnType<typeof vi.fn> };
  let applied: AuditFilters[];
  const el = () => fixture.nativeElement as HTMLElement;
  const q = <T extends HTMLElement>(selector: string) => el().querySelector(selector) as T;

  const change = (selector: string, value: string, type: 'change' | 'input' = 'change') => {
    const control = q<HTMLInputElement | HTMLSelectElement>(selector);
    control.value = value;
    control.dispatchEvent(new Event(type));
  };

  const create = async (users: any[] = USERS) => {
    admin = { users: signal<any[]>(users), loadUsers: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [AdminActivityFiltersComponent],
      providers: [{ provide: AdminFacade, useValue: admin }],
    }).compileComponents();
    fixture = TestBed.createComponent(AdminActivityFiltersComponent);
    fixture.componentRef.setInput('mode', 'events');
    fixture.componentRef.setInput('actions', ['LOGIN', 'ACCION_NUEVA']);
    applied = [];
    fixture.componentInstance.apply.subscribe((f) => applied.push(f));
    fixture.detectChanges();
  };

  afterEach(() => localStorage.removeItem('pai_lang'));
  beforeEach(() => localStorage.removeItem('pai_lang'));

  it('en modo eventos filtra por usuario, acción y fechas', async () => {
    await create();
    expect(admin.loadUsers).not.toHaveBeenCalled();
    expect(q('#activity-action').textContent).toContain('Inicio de sesión');
    expect(q('#activity-action').textContent).toContain('ACCION_NUEVA');
    expect(q('#activity-route')).toBeNull();

    change('#activity-user', 'u1');
    change('#activity-action', 'LOGIN');
    change('#activity-from', '2026-12-01');
    change('#activity-to', '2026-12-15');
    q<HTMLButtonElement>('button[type="submit"]').click();
    expect(applied[0]).toEqual({
      ...EMPTY_AUDIT_FILTERS,
      userId: 'u1',
      action: 'LOGIN',
      from: '2026-12-01',
      to: '2026-12-15',
    });
  });

  it('en modo peticiones filtra por ruta, método y lecturas, y limpia los filtros', async () => {
    await create();
    fixture.componentRef.setInput('mode', 'requests');
    fixture.detectChanges();
    expect(q('#activity-action')).toBeNull();

    change('#activity-route', '/api/projects', 'input');
    change('#activity-method', 'PUT');
    const reads = q<HTMLInputElement>('#activity-reads');
    reads.checked = true;
    reads.dispatchEvent(new Event('change'));
    q<HTMLFormElement>('form').dispatchEvent(new Event('submit'));
    expect(applied[0]).toMatchObject({ route: '/api/projects', method: 'PUT', includeReads: true });

    (
      el().querySelector('.admin-activity-filters__actions .btn-secondary') as HTMLButtonElement
    ).click();
    expect(applied[1]).toEqual(EMPTY_AUDIT_FILTERS);
    expect(fixture.componentInstance.draft()).toEqual(EMPTY_AUDIT_FILTERS);
  });

  it('refleja los filtros aplicados desde fuera y carga los usuarios si faltan', async () => {
    await create([]);
    expect(admin.loadUsers).toHaveBeenCalled();
    fixture.componentRef.setInput('filters', { ...EMPTY_AUDIT_FILTERS, action: 'LOGIN' });
    fixture.detectChanges();
    expect(fixture.componentInstance.draft().action).toBe('LOGIN');
  });

  it('muestra los textos en catalán', async () => {
    await create();
    TestBed.inject(LayoutService).language.set('catalan');
    fixture.detectChanges();
    expect(el().textContent).toContain('Totes les accions');
    expect(el().textContent).toContain('Inici de sessió');
  });
});
