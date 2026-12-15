import { ComponentFixture, TestBed } from '@angular/core/testing';
import { computed, signal } from '@angular/core';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AdminActivityComponent, formatBytes } from './admin-activity.component';
import { AdminAuditFacade } from '../../services/admin-audit.facade';
import { AdminFacade } from '../../services/admin.facade';
import { LayoutService } from '../../../../services/layout.service';
import { EMPTY_AUDIT_FILTERS } from '../../models/audit.model';

const mockFacade = () => {
  const page = signal(1);
  const total = signal(120);
  const facade = {
    mode: signal<'events' | 'requests'>('events'),
    filters: signal({ ...EMPTY_AUDIT_FILTERS }),
    page,
    total,
    events: signal<any[]>([
      { _id: 'e1', action: 'LOGIN', requestId: 'req-1', createdAt: '2026-12-15T10:00:00Z' },
    ]),
    requests: signal<any[]>([
      {
        _id: 'r1',
        requestId: 'a',
        method: 'PUT',
        path: '/x',
        status: 200,
        durationMs: 1,
        createdAt: '2026-12-15T10:00:00Z',
      },
    ]),
    loading: signal(false),
    error: signal(false),
    actions: signal<string[]>(['LOGIN']),
    stats: signal<any>({ requests: 1500, events: 30, requestStorageBytes: 3 * 1024 * 1024 }),
    selected: signal<any>(null),
    totalPages: computed(() => Math.ceil(total() / 50)),
    init: vi.fn(),
    setMode: vi.fn(),
    applyFilters: vi.fn(),
    goToPage: vi.fn(),
    openRequest: vi.fn(),
    openRequestById: vi.fn(),
    closeDetail: vi.fn(),
  };
  return facade;
};

describe('formatBytes', () => {
  it('elige la unidad adecuada', () => {
    expect(formatBytes(null)).toBe('—');
    expect(formatBytes(undefined)).toBe('—');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(3 * 1024 ** 3)).toBe('3.0 GB');
    expect(formatBytes(5 * 1024 ** 4)).toBe('5120.0 GB');
  });
});

describe('AdminActivityComponent', () => {
  let fixture: ComponentFixture<AdminActivityComponent>;
  let facade: ReturnType<typeof mockFacade>;
  const el = () => fixture.nativeElement as HTMLElement;
  const buttons = () => [...el().querySelectorAll('button')] as HTMLButtonElement[];
  const button = (text: string) => buttons().find((b) => b.textContent!.trim() === text)!;

  afterEach(() => localStorage.removeItem('pai_lang'));

  beforeEach(async () => {
    localStorage.removeItem('pai_lang');
    facade = mockFacade();
    await TestBed.configureTestingModule({
      imports: [AdminActivityComponent],
      providers: [
        { provide: AdminAuditFacade, useValue: facade },
        { provide: AdminFacade, useValue: { users: signal([]), loadUsers: vi.fn() } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AdminActivityComponent);
    fixture.detectChanges();
  });

  it('carga la actividad al abrirse y muestra el tamaño del registro y la página', () => {
    expect(facade.init).toHaveBeenCalledTimes(1);
    expect(el().textContent).toContain('1500 peticiones · 30 eventos · 3.0 MB');
    expect(el().textContent).toContain('Página 1 de 3 (120 registros)');
    expect(el().textContent).toContain('Inicio de sesión');
  });

  it('cambia de modo, actualiza, pasa de página y aplica filtros desde la vista', () => {
    button('Todas las peticiones').click();
    expect(facade.setMode).toHaveBeenCalledWith('requests');
    button('Actualizar').click();
    expect(facade.init).toHaveBeenCalledTimes(2);
    expect(button('Anterior').disabled).toBe(true);
    button('Siguiente').click();
    expect(facade.goToPage).toHaveBeenCalledWith(2);

    facade.page.set(3);
    fixture.detectChanges();
    expect(button('Siguiente').disabled).toBe(true);
    button('Anterior').click();
    expect(facade.goToPage).toHaveBeenCalledWith(2);

    button('Filtrar').click();
    expect(facade.applyFilters).toHaveBeenCalledWith(EMPTY_AUDIT_FILTERS);
  });

  it('abre la petición de un evento y el detalle de una petición', () => {
    button('Ver petición').click();
    expect(facade.openRequestById).toHaveBeenCalledWith('req-1');

    facade.mode.set('requests');
    fixture.detectChanges();
    expect(el().querySelector('.admin-activity__mode--active')!.textContent).toContain(
      'Todas las peticiones',
    );
    button('Detalle').click();
    expect(facade.openRequest).toHaveBeenCalledWith('r1');

    facade.selected.set({
      _id: 'r1',
      requestId: 'a',
      method: 'PUT',
      path: '/x',
      createdAt: '2026-12-15T10:00:00Z',
    });
    fixture.detectChanges();
    expect(el().querySelector('app-admin-activity-detail')).not.toBeNull();
    button('Cerrar').click();
    expect(facade.closeDetail).toHaveBeenCalled();
  });

  it('muestra los estados de carga, error y sin estadísticas', () => {
    facade.loading.set(true);
    fixture.detectChanges();
    expect(el().textContent).toContain('Cargando actividad…');
    facade.error.set(true);
    facade.stats.set(null);
    fixture.detectChanges();
    expect(el().textContent).toContain('No se pudo cargar la actividad.');
    expect(el().querySelector('.admin-activity__stats')).toBeNull();
    expect(el().querySelector('app-admin-activity-list')).toBeNull();
  });

  it('se muestra en catalán', () => {
    TestBed.inject(LayoutService).language.set('catalan');
    fixture.detectChanges();
    expect(el().textContent).toContain('Activitat dels usuaris');
    expect(el().textContent).toContain('1500 peticions · 30 esdeveniments · 3.0 MB');
    expect(el().textContent).toContain('Totes les peticions');
  });
});
