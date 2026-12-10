import { Injectable, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { LayoutService } from '../../../services/layout.service';
import { TranslationService } from '../../../services/translation.service';
import { AppDialogsService } from '../../../services/app-dialogs.service';
import { CurriculumFacade } from '../../curriculum/services/curriculum.facade';
import { ProjectsFacade } from '../../projects/services/projects.facade';
import { ProjectActionsService } from '../../projects/services/project-actions.service';
import { NotificationsFacade } from '../../notifications/services/notifications.facade';
import { findProjectsWithSameSelection } from '../../projects/utils/selection-match';
import { Project } from '../../projects/models/project.model';

/**
 * Petición de generación de un proyecto: valida la selección, avisa de proyectos con la
 * misma selección y lo pone en la cola. La expone `AppFacade`.
 */
@Injectable({ providedIn: 'root' })
export class GenerationRequestService {
  private layout = inject(LayoutService);
  private trans = inject(TranslationService);
  private dialogs = inject(AppDialogsService);
  private curriculum = inject(CurriculumFacade);
  private projects = inject(ProjectsFacade);
  private actions = inject(ProjectActionsService);
  private notifications = inject(NotificationsFacade);

  showDuplicateModal = signal<boolean>(false);
  duplicateProjects = signal<Project[]>([]);

  generateProject(): void {
    if (this.curriculum.selectedRas().length === 0) {
      const t = this.trans.t();
      this.dialogs.showInfo(t.modalAttention, t.modalSelectAtLeastOne);
      return;
    }
    // Aviso de duplicados: si ya hay proyectos con exactamente los mismos RAs/CEs.
    const duplicates = findProjectsWithSameSelection(
      this.projects.projectsHistory() || [],
      this.curriculum.selectedRas(),
    );
    if (duplicates.length > 0) {
      this.duplicateProjects.set(duplicates);
      this.showDuplicateModal.set(true);
      return;
    }
    this.enqueueGeneration();
  }

  confirmDuplicates(): void {
    this.showDuplicateModal.set(false);
    this.enqueueGeneration();
  }

  cancelDuplicates(): void {
    this.showDuplicateModal.set(false);
  }

  openDuplicateProject(project: Project): void {
    this.showDuplicateModal.set(false);
    this.actions.viewPastProject(project);
  }

  private enqueueGeneration(): void {
    this.notifications.clearLatestNotification?.();
    this.projects.historyTab.set(this.curriculum.tipoNivel());
    this.notifications.openRecentActivity();
    this.dialogs.showToast(this.trans.t().toastProjectQueued);
    this.projects.isGenerating.set(true);
    this.projects.generateProject(this.layout.language()).subscribe({
      next: () => this.onGenerateSuccess(),
      error: (err) => this.onGenerateError(err),
    });
  }

  private onGenerateSuccess(): void {
    this.projects.isGenerating.set(false);
    this.curriculum.clearSelection();
    this.projects.extraInstructions?.set('');
    this.projects.loadHistory();
    // El proyecto ya existe en el backend: resincronizamos notificaciones para
    // que aparezca de inmediato en el modal de actividad reciente.
    this.notifications.loadNotifications();
    this.layout.switchView('history');
  }

  private onGenerateError(err: HttpErrorResponse): void {
    console.error('Error:', err);
    const message = err.error?.error || err.error?.message || err.message || 'Error desconocido';
    this.dialogs.showError(this.trans.t().modalGenerationError, message);
    this.projects.isGenerating.set(false);
  }
}
