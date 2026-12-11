import { Component, input, output, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TranslationService } from '../../../../services/translation.service';
import { ActivityItem } from '../../models/notification.model';
import { activityStartTime } from '../../utils/activity-time';
import { InvitationListComponent } from '../invitation-list/invitation-list.component';
import { LocalDatePipe } from '../../../../pipes/local-date.pipe';
import { translateGenerationError, translateNotificationTitle } from '../../utils/notification-text';

@Component({
  selector: 'app-recent-activity-modal',
  standalone: true,
  imports: [LocalDatePipe, CommonModule, InvitationListComponent],
  templateUrl: './recent-activity-modal.component.html',
})
export class RecentActivityModalComponent {
  trans = inject(TranslationService);
  isOpen = input<boolean>(false);
  recentProjects = input<ActivityItem[]>([]);
  now = input<number>(Date.now());
  closeModal = output<void>();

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

  /** Módulos del proyecto o, si no hay, el título (traducido si es uno fijo del backend). */
  displayTitle(p: ActivityItem): string {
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
