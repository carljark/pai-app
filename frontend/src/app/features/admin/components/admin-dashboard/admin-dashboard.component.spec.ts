import { TestBed } from '@angular/core/testing';
import { Component } from '@angular/core';
import { describe, it, expect, beforeEach } from 'vitest';
import { AdminDashboardComponent } from './admin-dashboard.component';
import { AdminSettingsComponent } from '../admin-settings/admin-settings.component';
import { ProjectsTransferComponent } from '../projects-transfer/projects-transfer.component';
import { AdminSolicitudesComponent } from '../admin-solicitudes/admin-solicitudes.component';
import { AdminUsersComponent } from '../admin-users/admin-users.component';
import { AdminAnalyticsComponent } from '../admin-analytics/admin-analytics.component';
import { AdminFeedbackComponent } from '../admin-feedback/admin-feedback.component';
import { AdminLogsComponent } from '../admin-logs/admin-logs.component';
import { AdminActivityComponent } from '../admin-activity/admin-activity.component';

// Cada sección tiene su propio spec; aquí solo se comprueba que el panel las reúne todas
const SECTIONS = [
  'app-admin-settings',
  'app-projects-transfer',
  'app-admin-solicitudes',
  'app-admin-users',
  'app-admin-analytics',
  'app-admin-feedback',
  'app-admin-logs',
  'app-admin-activity',
];
const stub = (selector: string) =>
  Component({ selector, standalone: true, template: '' })(class {});

describe('AdminDashboardComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [AdminDashboardComponent] })
      .overrideComponent(AdminDashboardComponent, {
        remove: {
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
        },
        add: { imports: SECTIONS.map(stub) },
      })
      .compileComponents();
  });

  it('muestra todas las secciones del panel en orden', () => {
    const fixture = TestBed.createComponent(AdminDashboardComponent);
    fixture.detectChanges();
    const tags = [...(fixture.nativeElement as HTMLElement).children].map((c) =>
      c.tagName.toLowerCase(),
    );
    expect(tags).toEqual(SECTIONS);
  });
});
