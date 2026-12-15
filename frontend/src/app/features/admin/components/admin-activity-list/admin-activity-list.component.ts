import { Component, inject, input, output } from '@angular/core';
import { TranslationService } from '../../../../services/translation.service';
import { LocalDatePipe } from '../../../../pipes/local-date.pipe';
import { AuditEvent, AuditMode, AuditRequestSummary } from '../../models/audit.model';

/** Detalles de un evento que no aportan en la lista (ya se muestran aparte o son ruido). */
const HIDDEN_DETAILS = new Set(['title', 'cascadeLog', 'errorCascadeLog']);
const MAX_DETAILS_LENGTH = 160;

/** Lista de la sección «Actividad»: eventos de negocio o peticiones, según el modo. */
@Component({
  selector: 'app-admin-activity-list',
  standalone: true,
  imports: [LocalDatePipe],
  templateUrl: './admin-activity-list.component.html',
  styleUrl: './admin-activity-list.component.scss',
})
export class AdminActivityListComponent {
  t = inject(TranslationService).t;

  mode = input.required<AuditMode>();
  events = input<AuditEvent[]>([]);
  requests = input<AuditRequestSummary[]>([]);
  openRequest = output<string>();
  openRequestById = output<string>();

  actionLabel(action: string): string {
    return this.t().adminActivityActions[action] ?? action;
  }

  eventUser(event: AuditEvent): string {
    if (event.userId) return `${event.userId.name} (${event.userId.email})`;
    return event.details?.['email']
      ? String(event.details['email'])
      : this.t().adminActivityDeletedUser;
  }

  /** Resumen compacto de los detalles del evento (`clave: valor`), recortado. */
  eventDetails(event: AuditEvent): string {
    const entries = Object.entries(event.details ?? {}).filter(([key]) => !HIDDEN_DETAILS.has(key));
    const text = entries
      .map(([key, value]) => `${key}: ${typeof value === 'object' ? JSON.stringify(value) : value}`)
      .join(' · ');
    return text.length > MAX_DETAILS_LENGTH ? `${text.slice(0, MAX_DETAILS_LENGTH)}…` : text;
  }

  requestUser(request: AuditRequestSummary): string {
    if (request.anonymized) return this.t().adminActivityAnonymized;
    return request.userEmail ?? this.t().adminActivityAnonymous;
  }

  isError(request: AuditRequestSummary): boolean {
    return (request.status ?? 0) >= 400;
  }
}
