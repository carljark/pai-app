import { TestBed } from '@angular/core/testing';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { AdminAuditFacade } from './admin-audit.facade';
import { EMPTY_AUDIT_FILTERS } from '../models/audit.model';

const page = (items: unknown[], total = items.length) => ({ items, total, page: 1, pageSize: 50 });

describe('AdminAuditFacade', () => {
  let facade: AdminAuditFacade;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    facade = TestBed.inject(AdminAuditFacade);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('al iniciar carga acciones, tamaño y la primera página de eventos', () => {
    facade.init();
    http.expectOne('/api/admin/audit/actions').flush(['LOGIN']);
    http
      .expectOne('/api/admin/audit/stats')
      .flush({ requests: 10, events: 2, requestStorageBytes: 2048 });
    const req = http.expectOne((r) => r.url === '/api/admin/audit/events');
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.has('userId')).toBe(false);
    req.flush(page([{ _id: 'e1', action: 'LOGIN', createdAt: '2026-12-15' }], 120));

    expect(facade.actions()).toEqual(['LOGIN']);
    expect(facade.stats()?.requests).toBe(10);
    expect(facade.events()).toHaveLength(1);
    expect(facade.total()).toBe(120);
    expect(facade.totalPages()).toBe(3);
    expect(facade.loading()).toBe(false);
  });

  it('en modo peticiones envía solo los filtros con valor de ese modo', () => {
    facade.mode.set('requests');
    facade.applyFilters({
      ...EMPTY_AUDIT_FILTERS,
      userId: 'u1',
      action: 'LOGIN',
      route: '/api/projects',
      method: 'PUT',
      includeReads: true,
      from: '2026-12-01',
    });
    const req = http.expectOne((r) => r.url === '/api/admin/audit/requests');
    const params = req.request.params;
    expect(params.get('userId')).toBe('u1');
    expect(params.get('route')).toBe('/api/projects');
    expect(params.get('method')).toBe('PUT');
    expect(params.get('includeReads')).toBe('true');
    expect(params.get('from')).toBe('2026-12-01');
    expect(params.has('action')).toBe(false);
    expect(params.has('to')).toBe(false);
    req.flush(page([{ _id: 'r1', requestId: 'a', method: 'PUT', path: '/x', createdAt: '' }]));
    expect(facade.requests()).toHaveLength(1);
  });

  it('cambia de modo y de página volviendo a cargar, sin salirse del rango', () => {
    facade.setMode('requests');
    http.expectOne((r) => r.url === '/api/admin/audit/requests').flush(page([], 75));
    expect(facade.page()).toBe(1);

    facade.goToPage(2);
    const second = http.expectOne((r) => r.url === '/api/admin/audit/requests');
    expect(second.request.params.get('page')).toBe('2');
    second.flush(page([], 75));
    facade.goToPage(3);
    facade.goToPage(0);
    http.expectNone((r) => r.url === '/api/admin/audit/requests');
    expect(facade.page()).toBe(2);
  });

  it('marca el error si falla la carga y vacía acciones y tamaño', () => {
    facade.init();
    http.expectOne('/api/admin/audit/actions').flush('x', { status: 500, statusText: 'Error' });
    http.expectOne('/api/admin/audit/stats').flush('x', { status: 500, statusText: 'Error' });
    http
      .expectOne((r) => r.url === '/api/admin/audit/events')
      .flush('x', { status: 500, statusText: 'Error' });
    expect(facade.error()).toBe(true);
    expect(facade.loading()).toBe(false);
    expect(facade.actions()).toEqual([]);
    expect(facade.stats()).toBeNull();
  });

  it('abre el detalle de una petición por su id o por el requestId de un evento, y lo cierra', () => {
    facade.openRequest('r1');
    http
      .expectOne('/api/admin/audit/requests/r1')
      .flush({ _id: 'r1', requestId: 'a', method: 'GET', path: '/x', createdAt: '' });
    expect(facade.selected()?._id).toBe('r1');
    facade.closeDetail();
    expect(facade.selected()).toBeNull();

    facade.openRequestById('a');
    const search = http.expectOne((r) => r.url === '/api/admin/audit/requests');
    expect(search.request.params.get('requestId')).toBe('a');
    expect(search.request.params.get('includeReads')).toBe('true');
    search.flush(page([{ _id: 'r9' }]));
    http
      .expectOne('/api/admin/audit/requests/r9')
      .flush({ _id: 'r9', requestId: 'a', method: 'GET', path: '/x', createdAt: '' });
    expect(facade.selected()?._id).toBe('r9');
  });

  it('marca el error si no encuentra la petición o falla el detalle', () => {
    facade.openRequestById('nada');
    http.expectOne((r) => r.url === '/api/admin/audit/requests').flush(page([]));
    expect(facade.error()).toBe(true);

    facade.error.set(false);
    facade.openRequestById('caida');
    http
      .expectOne((r) => r.url === '/api/admin/audit/requests')
      .flush('x', { status: 500, statusText: 'Error' });
    expect(facade.error()).toBe(true);

    facade.error.set(false);
    facade.openRequest('r1');
    http.expectOne('/api/admin/audit/requests/r1').flush('x', { status: 404, statusText: 'No' });
    expect(facade.error()).toBe(true);
  });
});
