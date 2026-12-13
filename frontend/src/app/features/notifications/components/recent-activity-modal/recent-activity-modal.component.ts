import { Component, input, output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslationService } from '../../../../services/translation.service';
import { ActivityItem } from '../../models/notification.model';
import { activityStartTime } from '../../utils/activity-time';
import { InvitationListComponent } from '../invitation-list/invitation-list.component';
import { LocalDatePipe } from '../../../../pipes/local-date.pipe';
import {
  translateGenerationError,
  translateNotificationTitle,
} from '../../utils/notification-text';
import { LayoutService } from '../../../../services/layout.service';
import { buildViewUrl } from '../../../../services/view-route';
import { ProjectNamesService } from '../../../projects/services/project-names.service';

@Component({
  selector: 'app-recent-activity-modal',
  standalone: true,
  imports: [LocalDatePipe, CommonModule, InvitationListComponent],
  templateUrl: './recent-activity-modal.component.html',
  styleUrl: './recent-activity-modal.component.scss',
})
export class RecentActivityModalComponent {
  trans = inject(TranslationService);
  isOpen = input<boolean>(false);
  recentProjects = input<ActivityItem[]>([]);
  now = input<number>(Date.now());
  closeModal = output<void>();
  private layout = inject(LayoutService);
  private names = inject(ProjectNamesService);

  constructor() {
    this.names.ensureLoaded();
  }

  /** Id del proyecto terminado al que lleva el elemento, o `null` si aún no se puede abrir. */
  projectIdOf(p: ActivityItem): string | null {
    if (p.status !== 'publicado' && p.status !== 'borrador') return null;
    return p.projectId || p._id || null;
  }

  /** Enlace real al proyecto en el taller (permite abrirlo en otra pestaña). */
  projectHref(projectId: string): string {
    return buildViewUrl({ view: 'taller', project: projectId }, window.location.pathname);
  }

  /**
   * Clic normal: cierra el modal y abre el proyecto sin recargar la página. Con teclas
   * modificadoras o botón central se deja actuar al navegador (otra pestaña o ventana).
   */
  openProject(event: MouseEvent, projectId: string): void {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    this.closeModal.emit();
    this.layout.switchView('taller', projectId);
    this.layout.requestedProject.set(projectId);
  }

  formatElapsed(seconds: number): string {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  }

  getElapsedTime(project: ActivityItem | null | undefined): string {
    if (!project) return '00:00';
    const started = activityStartTime(project);
    const diffSec = Math.max(0, Math.floor((this.now() - started) / 1000));
    return this.formatElapsed(diffSec);
  }

  formatDurationMs(ms?: number): string {
    if (!ms) return '';
    return `${(ms / 1000).toFixed(1)}s`;
  }

  isToday(dateVal: string | Date | null | undefined): boolean {
    if (!dateVal) return false;
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return false;
    const nowDate = new Date(this.now());
    return (
      d.getFullYear() === nowDate.getFullYear() &&
      d.getMonth() === nowDate.getMonth() &&
      d.getDate() === nowDate.getDate()
    );
  }

  /** Email o nombre del autor; `userId` puede venir poblado (objeto) o como id. */
  ownerLabel(p: ActivityItem): string | undefined {
    const ownerEmail = typeof p.userId === 'object' ? p.userId.email : undefined;
    return p.userEmail || ownerEmail || p.userName;
  }

  /**
   * Nombre del proyecto en el idioma de la interfaz si está en el historial cargado; si no,
   * sus módulos o el título (traducido si es uno fijo del backend).
   */
  displayTitle(p: ActivityItem): string {
    const named = this.names.titleById(p.projectId || p._id);
    if (named) return named;
    if (p.modules && p.modules.length > 0) return p.modules.join(' + ');
    const t = this.trans.t();
    return translateNotificationTitle(p, t) || t.notifMultipleRas;
  }

  getErrorMessage(p: ActivityItem | null | undefined): string | null {
    const raw = this.rawErrorMessage(p);
    if (!p || (!raw && !p.errorCode)) return null;
    return translateGenerationError(p, raw, this.trans.t()) || null;
  }

  private rawErrorMessage(p: ActivityItem | null | undefined): string | null {
    if (!p) return null;
    if (p.errorDetail) return p.errorDetail;
    if (p.error) return p.error;
    if (
      p.status === 'error' &&
      p.message &&
      p.message !== p.title &&
      p.message !== 'Proyecto Educativo'
    ) {
      return p.message;
    }
    return null;
  }
}
