import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { tap } from 'rxjs';
import {
  AdminUser,
  CenterSettings,
  ActivityLog,
  AnalyticsData,
  InviteResult,
} from '../models/admin.model';

@Injectable({ providedIn: 'root' })
export class AdminFacade {
  private http = inject(HttpClient);

  users = signal<AdminUser[]>([]);
  /** Última invitación creada o reenviada en esta sesión. */
  lastInvite = signal<InviteResult | null>(null);
  settings = signal<CenterSettings | null>(null);
  logs = signal<ActivityLog[]>([]);
  analyticsData = signal<AnalyticsData | null>(null);

  loadUsers() {
    this.http.get<AdminUser[]>('/api/admin/users').subscribe((res) => this.users.set(res));
  }

  loadSettings() {
    this.http.get<CenterSettings>('/api/settings').subscribe((res) => this.settings.set(res));
  }

  loadLogs() {
    this.http.get<ActivityLog[]>('/api/admin/logs').subscribe((res) => this.logs.set(res));
  }

  loadAnalytics() {
    this.http.get<AnalyticsData>('/api/admin/analytics').subscribe({
      next: (res) => this.analyticsData.set(res),
      error: () => {
        // Sin analíticas: el panel muestra su estado vacío
      },
    });
  }

  formatDuration(seconds: number): string {
    const s = Math.max(0, Number(seconds) || 0);
    if (s < 60) return `${s}s`;
    const m = Math.floor(s / 60);
    if (m < 60) return `${m}m ${s % 60}s`;
    const h = Math.floor(m / 60);
    const remM = m % 60;
    return `${h}h ${remM}m`;
  }

  updateUserRole(userId: string, role: string) {
    return this.http
      .put(`/api/admin/users/${userId}/role`, { role })
      .pipe(tap(() => this.loadUsers()));
  }

  updateUserAi(userId: string, canUseAi: boolean) {
    return this.http
      .put(`/api/admin/users/${userId}/ai`, { canUseAi })
      .pipe(tap(() => this.loadUsers()));
  }

  /** Crea la cuenta y envía la invitación; el resultado queda en `lastInvite` para copiar el enlace. */
  inviteUser(name: string, email: string, lang: 'es' | 'ca') {
    return this.http
      .post<InviteResult>('/api/admin/users/invite', { name, email, lang })
      .pipe(tap((res) => this.afterInvite(res)));
  }

  resendInvitation(userId: string, lang: 'es' | 'ca') {
    return this.http
      .post<InviteResult>(`/api/admin/users/${userId}/invite`, { lang })
      .pipe(tap((res) => this.afterInvite(res)));
  }

  private afterInvite(res: InviteResult) {
    this.lastInvite.set(res);
    this.loadUsers();
  }

  deleteUser(userId: string) {
    return this.http.delete(`/api/admin/users/${userId}`).pipe(tap(() => this.loadUsers()));
  }

  saveSettings(payload: CenterSettings) {
    return this.http.put('/api/settings', payload).pipe(tap(() => this.loadSettings()));
  }
}
