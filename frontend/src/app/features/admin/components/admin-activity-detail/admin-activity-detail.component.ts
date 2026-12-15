import { Component, computed, inject, input, output } from '@angular/core';
import { TranslationService } from '../../../../services/translation.service';
import { LocalDatePipe } from '../../../../pipes/local-date.pipe';
import { AuditRequestEntry } from '../../models/audit.model';

type EntryField = 'params' | 'query' | 'body' | 'files' | 'response';

/** Detalle de una petición registrada: quién, cuándo, y su entrada y salida saneadas. */
@Component({
  selector: 'app-admin-activity-detail',
  standalone: true,
  imports: [LocalDatePipe],
  templateUrl: './admin-activity-detail.component.html',
  styleUrl: './admin-activity-detail.component.scss',
})
export class AdminActivityDetailComponent {
  t = inject(TranslationService).t;

  entry = input.required<AuditRequestEntry>();
  closed = output<void>();

  sections = computed(() => {
    const t = this.t();
    const labels: Record<EntryField, string> = {
      params: t.adminActivityParams,
      query: t.adminActivityQuery,
      body: t.adminActivityBody,
      files: t.adminActivityFiles,
      response: t.adminActivityResponse,
    };
    return (Object.keys(labels) as EntryField[]).map((field) => ({
      field,
      label: labels[field],
      json: this.toJson(this.entry()[field]),
    }));
  });

  userText = computed(() => {
    const entry = this.entry();
    if (entry.anonymized) return this.t().adminActivityAnonymized;
    return entry.userEmail ?? this.t().adminActivityAnonymous;
  });

  originText = computed(() => {
    const entry = this.entry();
    return [entry.source, entry.ip, entry.userAgent].filter(Boolean).join(' · ');
  });

  /** JSON legible, o `null` si el campo está vacío. */
  toJson(value: unknown): string | null {
    if (value === undefined || value === null) return null;
    if (typeof value === 'object' && Object.keys(value as object).length === 0) return null;
    return JSON.stringify(value, null, 2);
  }
}
