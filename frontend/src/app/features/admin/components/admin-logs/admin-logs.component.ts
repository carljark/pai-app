import { Component, inject } from '@angular/core';
import { AdminFacade } from '../../services/admin.facade';
import { ProjectsFacade } from '../../../projects/services/projects.facade';
import { ActivityLog } from '../../models/admin.model';
import { TranslationService } from '../../../../services/translation.service';
import { fill } from '../../i18n/fill';
import { LocalDatePipe } from '../../../../pipes/local-date.pipe';

/** Registro de actividad: quién hizo qué y, en las generaciones, modelo, tiempo y errores. */
@Component({
  selector: 'app-admin-logs',
  standalone: true,
  imports: [LocalDatePipe],
  templateUrl: './admin-logs.component.html',
  styleUrl: './admin-logs.component.scss',
})
export class AdminLogsComponent {
  adminFacade = inject(AdminFacade);
  private projects = inject(ProjectsFacade);
  t = inject(TranslationService).t;

  constructor() {
    this.adminFacade.loadLogs();
  }

  getLogModel(log: ActivityLog): string | null {
    if (log.details?.model) return log.details.model;
    if (log.projectId?.usedModel) return log.projectId.usedModel;
    const provider = log.details?.provider || log.projectId?.usedAiProvider;
    return provider ? this.projects.defaultModelForProvider(provider) || null : null;
  }

  getLogProviderLabel(log: ActivityLog): string | null {
    const p = log.details?.provider || log.projectId?.usedAiProvider;
    if (p === 'openrouter') return this.t().adminProviderSecondary;
    if (p === 'gemini') return this.t().adminProviderPrimary;
    return null;
  }

  getLogGenerationTime(log: ActivityLog): number | null {
    return log.details?.generationTimeMs || log.projectId?.generationTimeMs || null;
  }

  getLogPromptSize(log: ActivityLog): string | null {
    const prompt = log.details?.promptChars ?? log.projectId?.aiPromptChars;
    const instruction = log.details?.instructionChars ?? log.projectId?.aiInstructionChars;
    if (prompt == null && instruction == null) return null;
    const t = this.t();
    const parts: string[] = [];
    if (prompt != null) parts.push(fill(t.adminPromptChars, { n: prompt }));
    if (instruction != null) parts.push(fill(t.adminInstructionChars, { n: instruction }));
    return parts.join(' · ');
  }

  getLogAttemptErrors(log: ActivityLog): string[] {
    const cascadeLog: unknown = log.details?.cascadeLog;
    if (!Array.isArray(cascadeLog)) return [];
    return cascadeLog.filter(
      (entry: unknown): entry is string =>
        typeof entry === 'string' && entry.trim().length > 0 && !entry.trim().endsWith(': OK'),
    );
  }
}
