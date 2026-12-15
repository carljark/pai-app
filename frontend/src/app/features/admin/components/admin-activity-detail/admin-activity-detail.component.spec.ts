import { ComponentFixture, TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { AdminActivityDetailComponent } from './admin-activity-detail.component';
import { LayoutService } from '../../../../services/layout.service';
import { AuditRequestEntry } from '../../models/audit.model';

const ENTRY: AuditRequestEntry = {
  _id: 'r1',
  requestId: 'a',
  parentRequestId: 'padre',
  method: 'PUT',
  route: '/api/projects/:id',
  path: '/api/projects/p1',
  status: 200,
  durationMs: 15,
  source: 'mcp-interno',
  ip: '10.0.0.1',
  userAgent: 'Claude',
  userEmail: 'ana@test.com',
  params: { id: 'p1' },
  query: {},
  body: { rawText: { omitido: true, longitud: 40000 } },
  response: { ok: true },
  createdAt: '2026-12-15T10:00:00Z',
};

describe('AdminActivityDetailComponent', () => {
  let fixture: ComponentFixture<AdminActivityDetailComponent>;
  const el = () => fixture.nativeElement as HTMLElement;

  afterEach(() => localStorage.removeItem('pai_lang'));

  beforeEach(async () => {
    localStorage.removeItem('pai_lang');
    await TestBed.configureTestingModule({
      imports: [AdminActivityDetailComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(AdminActivityDetailComponent);
  });

  const render = (entry: AuditRequestEntry) => {
    fixture.componentRef.setInput('entry', entry);
    fixture.detectChanges();
  };

  it('muestra quién, cuándo, el origen y la entrada y salida en JSON', () => {
    render(ENTRY);
    const text = el().textContent!;
    expect(text).toContain('/api/projects/p1');
    expect(text).toContain('/api/projects/:id');
    expect(text).toContain('ana@test.com');
    expect(text).toContain('mcp-interno · 10.0.0.1 · Claude');
    expect(text).toContain('padre');
    const json = [...el().querySelectorAll('.admin-activity-detail__json')].map(
      (p) => p.textContent,
    );
    expect(json).toHaveLength(3);
    expect(json[1]).toContain('"omitido": true');
    expect(el().querySelectorAll('.admin-activity-detail__empty')).toHaveLength(2);
  });

  it('indica si no hay sesión o si los datos se borraron, sin ruta ni petición de origen', () => {
    render({ ...ENTRY, userEmail: undefined, route: undefined, parentRequestId: undefined });
    expect(el().textContent).toContain('Sin sesión');
    expect(el().textContent).not.toContain('padre');
    render({ ...ENTRY, anonymized: true });
    expect(el().textContent).toContain('Datos borrados');
  });

  it('avisa al cerrar y se muestra en catalán', () => {
    render(ENTRY);
    const spy = vi.fn();
    fixture.componentInstance.closed.subscribe(spy);
    (el().querySelector('.admin-activity-detail__header button') as HTMLButtonElement).click();
    expect(spy).toHaveBeenCalled();

    TestBed.inject(LayoutService).language.set('catalan');
    fixture.detectChanges();
    expect(el().textContent).toContain('Detall de la petició');
    expect(el().textContent).toContain('Dades enviades');
  });
});
