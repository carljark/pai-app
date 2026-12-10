import { Injectable, effect, inject, untracked } from '@angular/core';
import { TranslationService } from '../../../services/translation.service';
import { AppDialogsService } from '../../../services/app-dialogs.service';
import { ProjectsFacade } from '../../projects/services/projects.facade';
import { NotificationsFacade } from './notifications.facade';
import { AppNotification } from '../models/notification.model';
import { completedMessage, generationErrorMessage } from '../utils/notification-text';

/**
 * Convierte las notificaciones en avisos (proyecto generado, error, invitación) y refresca el
 * historial cuando cambia el estado de algún proyecto. Lo instancia `AppFacade`.
 */
@Injectable({ providedIn: 'root' })
export class GenerationNoticesService {
  private trans = inject(TranslationService);
  private dialogs = inject(AppDialogsService);
  private projects = inject(ProjectsFacade);
  private notifications = inject(NotificationsFacade);

  private shownCompletedProjectIds = new Set<string>();
  private lastHistorySignature = '';

  constructor() {
    this.initNotificationEffect();
    this.initHistoryRefreshEffect();
  }

  /** Permite volver a avisar de un proyecto que se borra o se reintenta. */
  forgetCompleted(projectId: string | undefined): void {
    if (projectId) this.shownCompletedProjectIds.delete(projectId);
  }

  private initNotificationEffect(): void {
    effect(() => {
      const notif = this.notifications.latestNotification();
      if (!notif) return;
      untracked(() => this.handle(notif));
    });
  }

  private handle(notif: AppNotification): void {
    const t = this.trans.t();
    if (notif.type === 'COMPLETED') {
      this.handleCompletedNotification(notif);
    } else if (notif.type === 'ERROR') {
      this.dialogs.showError(t.notifGenerationErrorTitle, generationErrorMessage(notif, t));
    } else if (notif.type === 'INVITATION') {
      // Invitación a colaborar recibida en tiempo real: quién invita y a qué proyecto
      const message = `${notif.userName} ${t.invitationInvitedYou} «${notif.title}»`;
      this.dialogs.showInfo(t.invitationToastTitle, message);
    }
  }

  /**
   * Refresca el historial cuando cambia el estado de algún proyecto en la lista
   * de notificaciones, tanto si el cambio llega por SSE como por el sondeo de
   * respaldo del modal.
   */
  private initHistoryRefreshEffect(): void {
    effect(() => {
      const signature = this.notifications
        .notifications()
        .map((n) => `${n.projectId}:${n.status}:${n.generationTimeMs ?? ''}`)
        .sort()
        .join('|');
      if (!signature || signature === this.lastHistorySignature) return;
      this.lastHistorySignature = signature;
      untracked(() => this.projects.loadHistory());
    });
  }

  private handleCompletedNotification(notif: AppNotification): void {
    const key = notif.projectId || notif.id || notif.message;
    if (this.shownCompletedProjectIds.has(key)) return;
    this.shownCompletedProjectIds.add(key);
    setTimeout(() => {
      const t = this.trans.t();
      this.dialogs.showInfo(t.modalProjectGenerated, completedMessage(notif, t), 'success');
    }, 100);
  }
}
