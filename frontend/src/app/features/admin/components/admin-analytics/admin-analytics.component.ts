import { Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { AdminFacade } from '../../services/admin.facade';
import { TranslationService } from '../../../../services/translation.service';

/** Métricas de uso: totales, tiempo y exportaciones por usuario y últimas exportaciones. */
@Component({
  selector: 'app-admin-analytics',
  standalone: true,
  imports: [DatePipe],
  templateUrl: './admin-analytics.component.html',
  styleUrl: './admin-analytics.component.scss',
})
export class AdminAnalyticsComponent {
  adminFacade = inject(AdminFacade);
  t = inject(TranslationService).t;

  constructor() {
    this.adminFacade.loadAnalytics();
  }

  roleLabel(role: string): string {
    return this.t().adminRoles[role] ?? role;
  }
}
