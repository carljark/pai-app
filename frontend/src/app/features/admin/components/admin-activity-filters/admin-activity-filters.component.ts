import { Component, effect, inject, input, output, signal } from '@angular/core';
import { AdminFacade } from '../../services/admin.facade';
import { TranslationService } from '../../../../services/translation.service';
import { AuditFilters, AuditMode, EMPTY_AUDIT_FILTERS } from '../../models/audit.model';

type TextField = 'userId' | 'action' | 'route' | 'method' | 'from' | 'to';

/** Filtros de la sección «Actividad»: usuario y fechas, y acción o ruta y método según el modo. */
@Component({
  selector: 'app-admin-activity-filters',
  standalone: true,
  templateUrl: './admin-activity-filters.component.html',
  styleUrl: './admin-activity-filters.component.scss',
})
export class AdminActivityFiltersComponent {
  admin = inject(AdminFacade);
  t = inject(TranslationService).t;

  mode = input.required<AuditMode>();
  actions = input<string[]>([]);
  filters = input<AuditFilters>(EMPTY_AUDIT_FILTERS);
  apply = output<AuditFilters>();

  readonly methods = ['POST', 'PUT', 'PATCH', 'DELETE', 'GET'];
  /** Borrador que se edita en el formulario y se aplica al pulsar «Filtrar». */
  draft = signal<AuditFilters>({ ...EMPTY_AUDIT_FILTERS });

  constructor() {
    effect(() => this.draft.set({ ...this.filters() }));
    if (this.admin.users().length === 0) this.admin.loadUsers();
  }

  setText(field: TextField, event: Event) {
    const value = (event.target as HTMLInputElement | HTMLSelectElement).value;
    this.draft.update((draft) => ({ ...draft, [field]: value }));
  }

  setIncludeReads(event: Event) {
    const checked = (event.target as HTMLInputElement).checked;
    this.draft.update((draft) => ({ ...draft, includeReads: checked }));
  }

  actionLabel(action: string): string {
    return this.t().adminActivityActions[action] ?? action;
  }

  submit(event: Event) {
    event.preventDefault();
    this.apply.emit({ ...this.draft() });
  }

  clear() {
    this.draft.set({ ...EMPTY_AUDIT_FILTERS });
    this.apply.emit({ ...EMPTY_AUDIT_FILTERS });
  }
}
