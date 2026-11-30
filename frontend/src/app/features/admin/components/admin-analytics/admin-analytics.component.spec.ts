import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { AdminAnalyticsComponent } from './admin-analytics.component';
import { AdminFacade } from '../../services/admin.facade';
import { LayoutService } from '../../../../services/layout.service';

const summary = {
  totalUsageSeconds: 3600,
  totalSessions: 5,
  totalDocxExports: 3,
  totalPdfExports: 2,
  totalProjectsGenerated: 4,
  totalUsers: 3,
};

const metric = (lastActive: string) => ({
  userId: '1',
  name: 'Test User',
  email: 'test@test.com',
  role: 'teacher',
  canUseAi: true,
  createdAt: new Date().toISOString(),
  totalDurationSeconds: 1200,
  sessionCount: 2,
  lastActive,
  docxExportsCount: 2,
  pdfExportsCount: 1,
  projectsGeneratedCount: 3,
});

describe('AdminAnalyticsComponent', () => {
  let fixture: ComponentFixture<AdminAnalyticsComponent>;
  let facade: any;
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  // LayoutService guarda el idioma en localStorage: no debe pasar a otros archivos de tests
  afterEach(() => localStorage.removeItem('pai_lang'));

  beforeEach(async () => {
    localStorage.removeItem('pai_lang');
    facade = {
      analyticsData: signal<any>(null),
      loadAnalytics: vi.fn(),
      formatDuration: vi.fn((s: number) => `${s}s`),
    };
    await TestBed.configureTestingModule({
      imports: [AdminAnalyticsComponent],
      providers: [{ provide: AdminFacade, useValue: facade }],
    }).compileComponents();
    fixture = TestBed.createComponent(AdminAnalyticsComponent);
    fixture.detectChanges();
  });

  it('carga las métricas y avisa mientras no llegan', () => {
    expect(facade.loadAnalytics).toHaveBeenCalledTimes(1);
    expect(text()).toContain('Cargando analíticas');
    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
    expect(facade.loadAnalytics).toHaveBeenCalledTimes(2);
  });

  it('muestra totales, métricas por usuario y exportaciones', () => {
    facade.analyticsData.set({
      summary,
      userMetrics: [metric(new Date().toISOString())],
      exportTimeline: [
        {
          _id: '1',
          action: 'EXPORT_DOCX',
          createdAt: new Date().toISOString(),
          userId: { _id: '1', name: 'Test User', email: 'test@test.com' },
          projectId: { _id: 'p1', title: 'Test Project' },
        },
        {
          _id: '2',
          action: 'EXPORT_PDF',
          createdAt: new Date().toISOString(),
          details: { projectTitle: 'Detalle' },
        },
        { _id: '3', action: 'EXPORT_DOCX', createdAt: new Date().toISOString() },
      ],
    });
    fixture.detectChanges();
    expect(text()).toContain('Analítica y métricas de uso');
    expect(text()).toContain('3600s');
    expect(text()).toContain('Profesor');
    expect(text()).toContain('WORD (.docx)');
    expect(text()).toContain('Test Project');
    expect(text()).toContain('Detalle');
    expect(text()).toContain('por Profesor');
    expect(text()).toContain('Proyecto');
    expect(text()).not.toContain('Sin actividad');
    expect(fixture.nativeElement.querySelector('.admin-analytics__format--pdf')).toBeTruthy();
  });

  it('indica los usuarios sin actividad y la ausencia de exportaciones', () => {
    facade.analyticsData.set({ summary, userMetrics: [metric('')], exportTimeline: [] });
    fixture.detectChanges();
    expect(text()).toContain('Sin actividad');
    expect(text()).toContain('No hay exportaciones registradas');
  });

  it('se traduce al catalán', () => {
    facade.analyticsData.set({ summary, userMetrics: [metric('')], exportTimeline: [] });
    TestBed.inject(LayoutService).language.set('catalan');
    fixture.detectChanges();
    expect(text()).toContain("Analítica i mètriques d'ús");
    expect(text()).toContain('Sense activitat');
    expect(text()).toContain('Professor');
    expect(fixture.componentInstance.roleLabel('otro')).toBe('otro');
  });
});
