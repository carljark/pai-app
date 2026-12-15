import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AdminActivityListComponent } from './admin-activity-list.component';
import { LayoutService } from '../../../../services/layout.service';
import { AuditEvent, AuditRequestSummary } from '../../models/audit.model';

const EVENTS: AuditEvent[] = [
  {
    _id: 'e1',
    action: 'RENAME_PROJECT',
    userId: { _id: 'u1', name: 'Ana', email: 'ana@test.com' },
    projectId: { _id: 'p1', title: 'Huerto escolar' },
    details: { title: 'Huerto escolar', previousTitle: 'Viejo', extra: { a: 1 } },
    requestId: 'req-1',
    createdAt: '2026-12-15T10:00:00Z',
  },
  {
    _id: 'e2',
    action: 'LOGIN_FAILED',
    details: { email: 'nadie@test.com', reason: 'x'.repeat(300) },
    createdAt: '2026-12-15T11:00:00Z',
  },
  { _id: 'e3', action: 'ACCION_NUEVA', userId: null, createdAt: '2026-12-15T12:00:00Z' },
];

const REQUESTS: AuditRequestSummary[] = [
  {
    _id: 'r1',
    requestId: 'a',
    method: 'PUT',
    path: '/api/projects/p1',
    status: 200,
    durationMs: 12,
    source: 'web',
    userEmail: 'ana@test.com',
    createdAt: '2026-12-15T10:00:00Z',
  },
  {
    _id: 'r2',
    requestId: 'b',
    method: 'POST',
    path: '/api/auth/login',
    status: 400,
    durationMs: 3,
    aborted: true,
    createdAt: '2026-12-15T10:01:00Z',
  },
  {
    _id: 'r3',
    requestId: 'c',
    method: 'GET',
    path: '/api/projects',
    anonymized: true,
    createdAt: '2026-12-15T10:02:00Z',
  },
];

describe('AdminActivityListComponent', () => {
  let fixture: ComponentFixture<AdminActivityListComponent>;
  const el = () => fixture.nativeElement as HTMLElement;

  afterEach(() => localStorage.removeItem('pai_lang'));

  beforeEach(async () => {
    localStorage.removeItem('pai_lang');
    await TestBed.configureTestingModule({
      imports: [AdminActivityListComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(AdminActivityListComponent);
  });

  const render = (mode: 'events' | 'requests', events = EVENTS, requests = REQUESTS) => {
    fixture.componentRef.setInput('mode', mode);
    fixture.componentRef.setInput('events', events);
    fixture.componentRef.setInput('requests', requests);
    fixture.detectChanges();
  };

  it('muestra los eventos con nombre legible, usuario, proyecto y detalles resumidos', () => {
    render('events');
    const items = el().querySelectorAll('.admin-activity-list__item');
    expect(items).toHaveLength(3);
    expect(items[0]!.textContent).toContain('Renombra proyecto');
    expect(items[0]!.textContent).toContain('Ana (ana@test.com)');
    expect(items[0]!.textContent).toContain('Huerto escolar');
    expect(items[0]!.textContent).toContain('previousTitle: Viejo · extra: {"a":1}');
    expect(items[1]!.textContent).toContain('nadie@test.com');
    expect(items[1]!.querySelector('.admin-activity-list__details')!.textContent!.trim()).toMatch(
      /…$/,
    );
    expect(items[2]!.textContent).toContain('ACCION_NUEVA');
    expect(items[2]!.textContent).toContain('Usuario eliminado');
    expect(el().querySelectorAll('.admin-activity-list__open')).toHaveLength(1);
  });

  it('pide abrir la petición de un evento', () => {
    render('events');
    const spy = vi.fn();
    fixture.componentInstance.openRequestById.subscribe(spy);
    (el().querySelector('.admin-activity-list__open') as HTMLButtonElement).click();
    expect(spy).toHaveBeenCalledWith('req-1');
  });

  it('muestra las peticiones con estado, duración, origen y usuario, y abre su detalle', () => {
    render('requests');
    const items = el().querySelectorAll('.admin-activity-list__item');
    expect(items[0]!.textContent).toContain('PUT /api/projects/p1');
    expect(items[0]!.textContent).toContain('12 ms');
    expect(items[0]!.textContent).toContain('web');
    expect(items[1]!.classList).toContain('admin-activity-list__item--error');
    expect(items[1]!.textContent).toContain('Sin sesión');
    expect(items[1]!.textContent).toContain('interrumpida');
    expect(items[2]!.textContent).toContain('Datos borrados');

    const spy = vi.fn();
    fixture.componentInstance.openRequest.subscribe(spy);
    (items[2]!.querySelector('.admin-activity-list__open') as HTMLButtonElement).click();
    expect(spy).toHaveBeenCalledWith('r3');
  });

  it('muestra el estado vacío en los dos modos y en catalán', () => {
    TestBed.inject(LayoutService).language.set('catalan');
    render('events', [], []);
    expect(el().textContent).toContain('No hi ha activitat que compleixi els filtres.');
    render('requests', [], []);
    expect(el().textContent).toContain('No hi ha activitat que compleixi els filtres.');
    render('events', EVENTS);
    expect(el().textContent).toContain('Canvia el nom del projecte');
  });
});
