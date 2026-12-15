import { Component, computed, inject } from '@angular/core';
import { AdminAuditFacade } from '../../services/admin-audit.facade';
import { TranslationService } from '../../../../services/translation.service';
import { fill } from '../../i18n/fill';
import { AuditMode } from '../../models/audit.model';
import { AdminActivityFiltersComponent } from '../admin-activity-filters/admin-activity-filters.component';
import { AdminActivityListComponent } from '../admin-activity-list/admin-activity-list.component';
import { AdminActivityDetailComponent } from '../admin-activity-detail/admin-activity-detail.component';

/** Formatea bytes en B, KB, MB o GB con un decimal. */
export const formatBytes = (bytes: number | null | undefined): string => {
  if (bytes == null) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${unit === 0 ? value : value.toFixed(1)} ${units[unit]}`;
};

/** Sección «Actividad»: eventos de negocio y todas las peticiones, con filtros, páginas y detalle. */
@Component({
  selector: 'app-admin-activity',
  standalone: true,
  imports: [
    AdminActivityFiltersComponent,
    AdminActivityListComponent,
    AdminActivityDetailComponent,
  ],
  templateUrl: './admin-activity.component.html',
  styleUrl: './admin-activity.component.scss',
})
export class AdminActivityComponent {
  audit = inject(AdminAuditFacade);
  t = inject(TranslationService).t;

  readonly modes: AuditMode[] = ['events', 'requests'];

  statsText = computed(() => {
    const stats = this.audit.stats();
    if (!stats) return '';
    const size = formatBytes(stats.requestStorageBytes);
    return fill(this.t().adminActivityStats, {
      requests: stats.requests,
      events: stats.events,
      size,
    });
  });

  pageText = computed(() =>
    fill(this.t().adminActivityPage, {
      page: this.audit.page(),
      pages: this.audit.totalPages(),
      total: this.audit.total(),
    }),
  );

  constructor() {
    this.audit.init();
  }

  modeLabel(mode: AuditMode): string {
    return mode === 'events' ? this.t().adminActivityEvents : this.t().adminActivityRequests;
  }
}
