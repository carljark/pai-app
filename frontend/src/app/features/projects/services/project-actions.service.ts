import { Injectable, effect, inject, untracked } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { LayoutService } from '../../../services/layout.service';
import { TranslationService } from '../../../services/translation.service';
import { AppDialogsService } from '../../../services/app-dialogs.service';
import { buildViewUrl } from '../../../services/view-route';
import { GenerationNoticesService } from '../../notifications/services/generation-notices.service';
import { Project, resolveProjectContent } from '../models/project.model';
import { ProjectsFacade } from './projects.facade';
import { projectErrorText } from '../../notifications/utils/notification-text';

const serverMessage = (err: HttpErrorResponse, fallback: string): string =>
  err.error?.error || err.error?.message || err.message || fallback;

/**
 * Acciones sobre proyectos ya creados: abrir (también el que pide la URL), borrar, copiar y
 * reintentar. Las expone `AppFacade`.
 */
@Injectable({ providedIn: 'root' })
export class ProjectActionsService {
  private layout = inject(LayoutService);
  private trans = inject(TranslationService);
  private dialogs = inject(AppDialogsService);
  private projects = inject(ProjectsFacade);
  private notices = inject(GenerationNoticesService);

  constructor() {
    this.initRequestedProjectEffect();
  }

  /**
   * Abre el proyecto que pide la URL (enlace, recarga o botones atrás/adelante) en cuanto el
   * historial está disponible. La URL ya indica la pantalla, así que no se añade otra entrada.
   */
  private initRequestedProjectEffect(): void {
    effect(() => {
      const id = this.layout.requestedProject();
      if (!id) return;
      const project = (this.projects.projectsHistory() || []).find((p) => p._id === id);
      if (!project) return;
      untracked(() => {
        this.layout.requestedProject.set(null);
        if (this.projects.currentProjectId() !== id) this.viewPastProject(project, false);
      });
    });
  }

  /** Abre un proyecto en el taller; `pushHistory: false` cuando ya lo indica la URL (atrás/adelante). */
  viewPastProject(project: Project, pushHistory = true): void {
    if (project.status === 'error') {
      const t = this.trans.t();
      this.dialogs.showError(t.viewError, projectErrorText(project, t) || t.modalUnknownError);
      return;
    }
    this.projects.currentProjectId.set(project._id);
    // Muestra la traducción al idioma de la interfaz si existe; si no, el original
    const view = resolveProjectContent(project, this.layout.language());
    this.projects.contentLanguage.set(view.language);
    this.projects.generatedProject.set(view.text || 'Sin contenido');
    this.projects.loadProjectFiles();
    if (pushHistory) this.layout.switchView('taller', project._id);
  }

  /** Abre el editor de un proyecto en una pestaña/ventana nueva mediante `?project=<id>`. */
  openProjectInNewWindow(project: Project): void {
    if (!project?._id) return;
    const path = buildViewUrl({ view: 'taller', project: project._id }, window.location.pathname);
    window.open(`${window.location.origin}${path}`, '_blank');
  }

  deleteProject(projectId: string): void {
    this.notices.forgetCompleted(projectId);
    const t = this.trans.t();
    this.dialogs.confirm(t.modalDeleteProject, t.modalDeleteConfirm, () => {
      this.projects.deleteProject(projectId).subscribe({
        next: () => {
          this.projects.loadHistory();
          this.dialogs.showConfirmModal.set(false);
        },
        error: (err) => {
          const message = err.error?.error || 'Error al borrar el proyecto';
          this.dialogs.showError(this.trans.t().modalDeleteError, message);
          this.dialogs.showConfirmModal.set(false);
        },
      });
    });
  }

  /** Copia el proyecto a nombre del usuario y recarga el historial para mostrar la copia. */
  cloneProject(project: Project): void {
    this.projects.cloneProject(project._id, this.layout.language()).subscribe({
      next: () => {
        this.projects.loadHistory();
        this.dialogs.showToast(this.trans.t().toastProjectCloned);
      },
      error: (err) => {
        const message = err.error?.error || err.message || 'Error desconocido';
        this.dialogs.showError(this.trans.t().modalCloneError, message);
      },
    });
  }

  retryProject(project: Project): void {
    this.notices.forgetCompleted(project?._id);
    this.projects.retryProject(project._id).subscribe({
      next: () => {
        const t = this.trans.t();
        this.dialogs.showInfo(t.modalProjectQueued, t.modalRetryQueuedDesc);
        this.projects.loadHistory();
      },
      error: (err) => {
        console.error('Error al reintentar proyecto:', err);
        const t = this.trans.t();
        this.dialogs.showError(t.modalRetryError, serverMessage(err, t.modalUnknownError));
      },
    });
  }
}
