import { Component } from '@angular/core';
import { AdminSettingsComponent } from '../admin-settings/admin-settings.component';
import { ProjectsTransferComponent } from '../projects-transfer/projects-transfer.component';
import { AdminSolicitudesComponent } from '../admin-solicitudes/admin-solicitudes.component';
import { AdminUsersComponent } from '../admin-users/admin-users.component';
import { AdminAnalyticsComponent } from '../admin-analytics/admin-analytics.component';
import { AdminFeedbackComponent } from '../admin-feedback/admin-feedback.component';
import { AdminLogsComponent } from '../admin-logs/admin-logs.component';
import { AdminActivityComponent } from '../admin-activity/admin-activity.component';

/** Panel de administración: cada sección es un componente propio que carga sus datos. */
@Component({
  selector: 'app-admin-dashboard',
  standalone: true,
  imports: [
    AdminSettingsComponent,
    ProjectsTransferComponent,
    AdminSolicitudesComponent,
    AdminUsersComponent,
    AdminAnalyticsComponent,
    AdminFeedbackComponent,
    AdminLogsComponent,
    AdminActivityComponent,
  ],
  templateUrl: './admin-dashboard.component.html',
})
export class AdminDashboardComponent {}
