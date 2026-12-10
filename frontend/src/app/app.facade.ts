import { Injectable, inject } from '@angular/core';
import { LayoutService } from './services/layout.service';
import { TranslationService } from './services/translation.service';
import { CurriculumFacade } from './features/curriculum/services/curriculum.facade';
import { ProjectsFacade } from './features/projects/services/projects.facade';
import { NotificationsFacade } from './features/notifications/services/notifications.facade';
import { PaiService } from './services/pai.service';
import { AuthFacade } from './features/auth/services/auth.facade';
import { TelemetryService } from './services/telemetry.service';
import { NivelesService } from './services/niveles.service';
import { AppDialogsService } from './services/app-dialogs.service';
import { AppSessionService } from './services/app-session.service';
import { GenerationNoticesService } from './features/notifications/services/generation-notices.service';
import { ProjectActionsService } from './features/projects/services/project-actions.service';
import { GenerationRequestService } from './features/generator/services/generation-request.service';
import { Project } from './features/projects/models/project.model';

/**
 * Punto de entrada de la aplicación para las vistas. Compone servicios con una
 * responsabilidad cada uno y mantiene la API que usan `app.html` y los componentes:
 * - `AppDialogsService`: modales de error, información y confirmación, y el toast;
 * - `AppSessionService`: efectos de sesión, currículo de la ESO y telemetría;
 * - `GenerationNoticesService`: avisos de generación y refresco del historial;
 * - `GenerationRequestService`: petición de generación y aviso de duplicados;
 * - `ProjectActionsService`: abrir, borrar, copiar y reintentar proyectos.
 */
@Injectable({ providedIn: 'root' })
export class AppFacade {
  layout = inject(LayoutService);
  trans = inject(TranslationService);
  curriculum = inject(CurriculumFacade);
  projects = inject(ProjectsFacade);
  notifications = inject(NotificationsFacade);
  paiService = inject(PaiService);
  auth = inject(AuthFacade);
  telemetry = inject(TelemetryService);
  niveles = inject(NivelesService);

  private dialogs = inject(AppDialogsService);
  private generation = inject(GenerationRequestService);
  private actions = inject(ProjectActionsService);

  errorTitle = this.dialogs.errorTitle;
  errorMessage = this.dialogs.errorMessage;
  showErrorModal = this.dialogs.showErrorModal;

  infoMessage = this.dialogs.infoMessage;
  infoTitle = this.dialogs.infoTitle;
  infoType = this.dialogs.infoType;
  showInfoModal = this.dialogs.showInfoModal;

  showConfirmModal = this.dialogs.showConfirmModal;
  confirmTitle = this.dialogs.confirmTitle;
  confirmMessage = this.dialogs.confirmMessage;
  confirmAction = this.dialogs.confirmAction;

  showDuplicateModal = this.generation.showDuplicateModal;
  duplicateProjects = this.generation.duplicateProjects;

  queueToastMessage = this.dialogs.queueToastMessage;
  queueToastRestartToken = this.dialogs.queueToastRestartToken;

  constructor() {
    // Servicios que solo registran efectos: se instancian con la fachada
    inject(AppSessionService);
    inject(GenerationNoticesService);
  }

  closeInfoModal(): void {
    this.dialogs.resetInfo();
    this.notifications.clearLatestNotification?.();
  }

  showToast(message: string): void {
    this.dialogs.showToast(message);
  }

  dismissQueueToast(): void {
    this.dialogs.dismissQueueToast();
  }

  generateProject(): void {
    this.generation.generateProject();
  }

  confirmDuplicates(): void {
    this.generation.confirmDuplicates();
  }

  cancelDuplicates(): void {
    this.generation.cancelDuplicates();
  }

  openDuplicateProject(project: Project): void {
    this.generation.openDuplicateProject(project);
  }

  openProjectInNewWindow(project: Project): void {
    this.actions.openProjectInNewWindow(project);
  }

  deleteProject(projectId: string): void {
    this.actions.deleteProject(projectId);
  }

  cloneProject(project: Project): void {
    this.actions.cloneProject(project);
  }

  retryProject(project: Project): void {
    this.actions.retryProject(project);
  }

  /** Abre un proyecto en el taller; `pushHistory: false` cuando ya lo indica la URL (atrás/adelante). */
  viewPastProject(project: Project, pushHistory = true): void {
    this.actions.viewPastProject(project, pushHistory);
  }
}
