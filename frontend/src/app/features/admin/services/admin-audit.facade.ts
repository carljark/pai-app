import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import {
  AuditEvent,
  AuditFilters,
  AuditMode,
  AuditPage,
  AuditRequestEntry,
  AuditRequestSummary,
  AuditStats,
  EMPTY_AUDIT_FILTERS,
} from '../models/audit.model';

const BASE = '/api/admin/audit';

/** Estado de la sección «Actividad» del panel: modo, filtros, página, resultados y detalle. */
@Injectable({ providedIn: 'root' })
export class AdminAuditFacade {
  private http = inject(HttpClient);

  mode = signal<AuditMode>('events');
  filters = signal<AuditFilters>({ ...EMPTY_AUDIT_FILTERS });
  page = signal(1);
  events = signal<AuditEvent[]>([]);
  requests = signal<AuditRequestSummary[]>([]);
  total = signal(0);
  pageSize = signal(50);
  loading = signal(false);
  error = signal(false);
  actions = signal<string[]>([]);
  stats = signal<AuditStats | null>(null);
  selected = signal<AuditRequestEntry | null>(null);

  totalPages = computed(() => Math.max(1, Math.ceil(this.total() / this.pageSize())));

  init() {
    this.loadActions();
    this.loadStats();
    this.load();
  }

  setMode(mode: AuditMode) {
    this.mode.set(mode);
    this.page.set(1);
    this.load();
  }

  applyFilters(filters: AuditFilters) {
    this.filters.set({ ...filters });
    this.page.set(1);
    this.load();
  }

  goToPage(page: number) {
    if (page < 1 || page > this.totalPages()) return;
    this.page.set(page);
    this.load();
  }

  load() {
    const mode = this.mode();
    this.loading.set(true);
    this.error.set(false);
    this.http
      .get<AuditPage<AuditEvent | AuditRequestSummary>>(`${BASE}/${mode}`, {
        params: this.params(mode),
      })
      .subscribe({
        next: (res) => this.setResult(mode, res),
        error: () => {
          this.loading.set(false);
          this.error.set(true);
        },
      });
  }

  loadActions() {
    this.http.get<string[]>(`${BASE}/actions`).subscribe({
      next: (actions) => this.actions.set(actions),
      error: () => this.actions.set([]),
    });
  }

  loadStats() {
    this.http.get<AuditStats>(`${BASE}/stats`).subscribe({
      next: (stats) => this.stats.set(stats),
      error: () => this.stats.set(null),
    });
  }

  /** Abre el detalle de una petición por su `_id`. */
  openRequest(id: string) {
    this.http.get<AuditRequestEntry>(`${BASE}/requests/${id}`).subscribe({
      next: (entry) => this.selected.set(entry),
      error: () => this.error.set(true),
    });
  }

  /** Abre la petición en la que se produjo un evento. */
  openRequestById(requestId: string) {
    const params = new HttpParams().set('requestId', requestId).set('includeReads', 'true');
    this.http.get<AuditPage<AuditRequestSummary>>(`${BASE}/requests`, { params }).subscribe({
      next: (res) => {
        const first = res.items[0];
        if (first) this.openRequest(first._id);
        else this.error.set(true);
      },
      error: () => this.error.set(true),
    });
  }

  closeDetail() {
    this.selected.set(null);
  }

  private setResult(mode: AuditMode, res: AuditPage<AuditEvent | AuditRequestSummary>) {
    if (mode === 'events') this.events.set(res.items as AuditEvent[]);
    else this.requests.set(res.items as AuditRequestSummary[]);
    this.total.set(res.total);
    this.pageSize.set(res.pageSize);
    this.loading.set(false);
  }

  /** Solo se envían los filtros con valor y los que tienen sentido en el modo actual. */
  private params(mode: AuditMode): HttpParams {
    const f = this.filters();
    const values: Record<string, string> = {
      page: String(this.page()),
      userId: f.userId,
      from: f.from,
      to: f.to,
    };
    if (mode === 'events') values['action'] = f.action;
    else
      Object.assign(values, {
        route: f.route,
        method: f.method,
        includeReads: f.includeReads ? 'true' : '',
      });
    return Object.entries(values)
      .filter(([, value]) => value !== '')
      .reduce((params, [key, value]) => params.set(key, value), new HttpParams());
  }
}
