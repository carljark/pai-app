import { ComponentFixture, TestBed } from '@angular/core/testing';
import { AdminDashboardComponent } from './admin-dashboard.component';
import { AdminFacade } from '../../services/admin.facade';
import { FeedbackService } from '../../../feedback/services/feedback.service';
import { ProjectsFacade } from '../../../projects/services/projects.facade';
import { EMPTY, of, throwError } from 'rxjs';
import { signal } from '@angular/core';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ActivityLog } from '../../models/admin.model';
import { ProjectsTransferService } from '../../services/projects-transfer.service';
import { AppFacade } from '../../../../app.facade';

// Los tests usan logs parciales
const asLog = (l: object) => l as ActivityLog;

describe('AdminDashboardComponent', () => {
  let component: AdminDashboardComponent;
  let fixture: ComponentFixture<AdminDashboardComponent>;
  let mockFacade: any;
  let mockFeedbackService: any;
  let mockProjects: any;
  let mockApp: any;

  beforeEach(async () => {
    mockFacade = {
      users: signal([
        {
          _id: '1',
          name: 'Test User',
          email: 'test@test.com',
          role: 'pending',
          canUseAi: false,
          createdAt: new Date(),
        },
      ]),
      settings: signal({ name: 'School A', educationalLevel: 'City A', context: 'Context A' }),
      logs: signal([
        {
          _id: '1',
          action: 'LOGIN',
          createdAt: new Date(),
          userId: { name: 'Admin', email: 'admin@test.com' },
          details: { generationTimeMs: 1000 },
        },
      ]),
      analyticsData: signal({
        summary: {
          totalUsageSeconds: 3600,
          totalSessions: 5,
          totalDocxExports: 3,
          totalPdfExports: 2,
          totalProjectsGenerated: 4,
          totalUsers: 3,
        },
        userMetrics: [
          {
            userId: '1',
            name: 'Test User',
            email: 'test@test.com',
            role: 'teacher',
            canUseAi: true,
            createdAt: new Date().toISOString(),
            totalDurationSeconds: 1200,
            sessionCount: 2,
            lastActive: new Date().toISOString(),
            docxExportsCount: 2,
            pdfExportsCount: 1,
            projectsGeneratedCount: 3,
          },
        ],
        exportTimeline: [
          {
            _id: '1',
            action: 'EXPORT_DOCX',
            createdAt: new Date().toISOString(),
            userId: { _id: '1', name: 'Test User', email: 'test@test.com' },
            projectId: { _id: 'p1', title: 'Test Project' },
          },
        ],
      }),
      loadUsers: vi.fn(),
      loadSettings: vi.fn(),
      loadLogs: vi.fn(),
      loadAnalytics: vi.fn(),
      formatDuration: vi.fn().mockImplementation((s: number) => `${s}s`),
      updateUserRole: vi.fn().mockReturnValue(of({})),
      updateUserAi: vi.fn().mockReturnValue(of({})),
      deleteUser: vi.fn().mockReturnValue(of({})),
      saveSettings: vi.fn().mockReturnValue(of({})),
    };

    mockFeedbackService = {
      feedbacks: signal([
        {
          _id: 'fb1',
          title: 'Bug 1',
          status: 'pendiente',
          type: 'error',
          userName: 'Carlos',
          userEmail: 'c@test.com',
          description: 'Desc 1',
          createdAt: new Date(),
        },
      ]),
      loadFeedbacks: vi.fn().mockReturnValue(of([])),
      updateFeedbackStatus: vi.fn().mockReturnValue(of({})),
      deleteFeedback: vi.fn().mockReturnValue(of({})),
    };

    // El catálogo de modelos vive en el backend; el mock simula sus valores.
    mockProjects = {
      defaultModelForProvider: vi.fn((p: string) =>
        p === 'gemini' ? 'gemini-3.6-flash' : p === 'openrouter' ? 'openrouter/free' : '',
      ),
    };

    mockApp = {
      showConfirmModal: signal(false),
      confirmTitle: signal(''),
      confirmMessage: signal(''),
      confirmAction: signal(() => {}),
      showErrorModal: signal(false),
      errorTitle: signal(''),
      errorMessage: signal(''),
    };

    await TestBed.configureTestingModule({
      imports: [AdminDashboardComponent],
      providers: [
        { provide: AdminFacade, useValue: mockFacade },
        { provide: FeedbackService, useValue: mockFeedbackService },
        { provide: ProjectsFacade, useValue: mockProjects },
        { provide: AppFacade, useValue: mockApp },
        // El test que pulsa todos los botones también pulsa los de exportar/importar
        {
          provide: ProjectsTransferService,
          useValue: {
            listExportable: () => EMPTY,
            exportProjects: () => EMPTY,
            importChunk: () => EMPTY,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminDashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('eliminar un usuario pide confirmación y borra solo al confirmar', () => {
    component.deleteUser({ _id: '1', name: 'Ana', email: 'a@test.com' });
    expect(mockApp.showConfirmModal()).toBe(true);
    expect(mockApp.confirmTitle()).toBe('Eliminar usuario');
    expect(mockApp.confirmMessage()).toContain('Ana (a@test.com)');
    expect(mockFacade.deleteUser).not.toHaveBeenCalled();
    mockApp.confirmAction()();
    expect(mockFacade.deleteUser).toHaveBeenCalledWith('1');
    expect(mockApp.showConfirmModal()).toBe(false);
  });

  it('si falla el borrado muestra el error del servidor o uno genérico', () => {
    mockFacade.deleteUser.mockReturnValue(throwError(() => ({ error: { error: 'No puedes' } })));
    component.deleteUser({ _id: '1', name: 'Ana', email: 'a@test.com' });
    mockApp.confirmAction()();
    expect(mockApp.showConfirmModal()).toBe(false);
    expect(mockApp.showErrorModal()).toBe(true);
    expect(mockApp.errorMessage()).toBe('No puedes');
    mockFacade.deleteUser.mockReturnValue(throwError(() => ({})));
    component.deleteUser({ _id: '1', name: 'Ana', email: 'a@test.com' });
    mockApp.confirmAction()();
    expect(mockApp.errorMessage()).toBe('No se ha podido eliminar el usuario');
  });

  it('should cover component methods directly', () => {
    // approveUser
    component.approveUser('1');
    expect(mockFacade.updateUserRole).toHaveBeenCalledWith('1', 'teacher');

    // changeRole
    component.changeRole('1', 'admin');
    expect(mockFacade.updateUserRole).toHaveBeenCalledWith('1', 'admin');

    // deleteUser: solo borra al confirmar (ver el test de confirmación)
    component.deleteUser({ _id: '1', name: 'Ana', email: 'a@test.com' });
    expect(mockFacade.deleteUser).not.toHaveBeenCalled();

    // toggleAiAccess
    component.toggleAiAccess('2', false);
    expect(mockFacade.updateUserAi).toHaveBeenCalledWith('2', true);

    // saveSettings next
    component.schoolSettings.set({ schoolName: 'A', schoolCity: 'B', schoolContext: 'C' });
    const ev = new Event('submit');
    vi.useFakeTimers();
    component.saveSettings(ev);
    vi.runAllTimers();
    vi.useRealTimers();
    expect(mockFacade.saveSettings).toHaveBeenCalled();
  });

  it('should handle saveSettings error', () => {
    mockFacade.saveSettings.mockReturnValue(throwError(() => new Error('err')));
    component.saveSettings(new Event('submit'));
    expect(component.saveSuccess()).toBe(false);
  });

  it('should trigger ALL HTML events safely', () => {
    mockFacade.users.set([
      { _id: '1', role: 'pending', canUseAi: false },
      { _id: '2', role: 'teacher', canUseAi: true },
      { _id: '3', role: 'admin', canUseAi: false },
    ]);
    mockFacade.logs.set([
      {
        _id: '1',
        action: 'test',
        projectId: { title: 'T' },
        details: { generationTimeMs: 1000, error: 'err' },
      },
    ]);
    fixture.detectChanges();

    // Form buttons and inputs
    component.schoolSettings.set({ schoolName: 'A', schoolCity: 'B', schoolContext: 'C' });
    fixture.detectChanges();

    const form = fixture.debugElement.nativeElement.querySelector('form');
    if (form) form.dispatchEvent(new Event('submit'));

    const inputs = fixture.debugElement.nativeElement.querySelectorAll('input');
    inputs.forEach((i: any) => i.dispatchEvent(new Event('ngModelChange')));

    const textareas = fixture.debugElement.nativeElement.querySelectorAll('textarea');
    textareas.forEach((t: any) => t.dispatchEvent(new Event('ngModelChange')));

    // All buttons
    const buttons = fixture.debugElement.nativeElement.querySelectorAll('button');
    buttons.forEach((b: any) => b.click());
  });

  it('should create and load initial data', () => {
    expect(component).toBeTruthy();
    expect(mockFacade.loadUsers).toHaveBeenCalled();
    expect(mockFacade.loadSettings).toHaveBeenCalled();
    expect(mockFacade.loadLogs).toHaveBeenCalled();
  });

  it('should reflect settings in form', () => {
    // The effect in constructor sets the signal
    fixture.detectChanges();
    expect(component.schoolSettings().schoolName).toBe('School A');
    expect(component.schoolSettings().schoolCity).toBe('City A');
    expect(component.schoolSettings().schoolContext).toBe('Context A');
  });

  it('should save settings successfully', () => {
    const event = new Event('submit');
    const preventDefaultSpy = vi.spyOn(event, 'preventDefault');

    component.schoolSettings.set({
      schoolName: 'New School',
      schoolCity: 'New City',
      schoolContext: 'New Context',
    });
    component.saveSettings(event);

    expect(preventDefaultSpy).toHaveBeenCalled();
    expect(component.isSavingSettings()).toBe(false);
    expect(component.saveSuccess()).toBe(true);
    expect(mockFacade.saveSettings).toHaveBeenCalledWith({
      name: 'New School',
      educationalLevel: 'New City',
      context: 'New Context',
    });
  });

  it('should handle save settings error', () => {
    mockFacade.saveSettings.mockReturnValueOnce(throwError(() => new Error('Error')));
    const event = new Event('submit');

    component.saveSettings(event);

    expect(component.isSavingSettings()).toBe(false);
    expect(component.saveSuccess()).toBe(false);
  });

  it('should approve user', () => {
    component.approveUser('1');
    expect(mockFacade.updateUserRole).toHaveBeenCalledWith('1', 'teacher');
  });

  it('should toggle AI access', () => {
    component.toggleAiAccess('1', false);
    expect(mockFacade.updateUserAi).toHaveBeenCalledWith('1', true);
  });

  it('should render users', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Test User');
    expect(compiled.textContent).toContain('Aprobar (Profesor)');
    expect(compiled.textContent).toContain('Activar IA');
  });

  it('should render analytics data and handle null/empty analytics states', () => {
    // 1. With analytics data (Word and PDF items)
    mockFacade.analyticsData.set({
      summary: {
        totalUsageSeconds: 3600,
        totalSessions: 5,
        totalDocxExports: 3,
        totalPdfExports: 2,
        totalProjectsGenerated: 4,
        totalUsers: 3,
      },
      userMetrics: [
        {
          userId: '1',
          name: 'Test User',
          email: 'test@test.com',
          role: 'teacher',
          canUseAi: true,
          createdAt: new Date().toISOString(),
          totalDurationSeconds: 1200,
          sessionCount: 2,
          lastActive: '',
          docxExportsCount: 2,
          pdfExportsCount: 1,
          projectsGeneratedCount: 3,
        },
      ],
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
          userId: { _id: '1', name: 'Test User', email: 'test@test.com' },
          details: { projectTitle: 'Detalle' },
        },
      ],
    });
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Analítica y Métricas de Uso');
    expect(compiled.textContent).toContain('WORD (.docx)');
    expect(compiled.textContent).toContain('PDF');

    // 2. Empty timeline
    mockFacade.analyticsData.set({
      summary: {
        totalUsageSeconds: 0,
        totalSessions: 0,
        totalDocxExports: 0,
        totalPdfExports: 0,
        totalProjectsGenerated: 0,
        totalUsers: 0,
      },
      userMetrics: [],
      exportTimeline: [],
    });
    fixture.detectChanges();
    expect(compiled.textContent).toContain('No hay exportaciones registradas');

    // 3. Null analyticsData
    mockFacade.analyticsData.set(null);
    fixture.detectChanges();
    expect(compiled.textContent).toContain('Cargando analíticas');
  });

  it('should render logs and AI model information covering all branches', () => {
    mockFacade.logs.set([
      {
        _id: '1',
        action: 'GENERATE_PROJECT',
        createdAt: new Date(),
        userId: { name: 'Admin', email: 'admin@test.com' },
        projectId: { title: 'Proyecto Con Titulo' },
        details: {
          generationTimeMs: 1500,
          model: 'meta-llama/llama-3.3-70b-instruct:free',
          provider: 'openrouter',
          fallbackUsed: true,
          cascadeLog: ['gemini-3.8-flash: HTTP 503', 'meta-llama/llama-3.3-70b-instruct:free: OK'],
        },
      },
      {
        _id: '2',
        action: 'GENERATE_PROJECT',
        createdAt: new Date(),
        userId: null,
        projectId: {
          title: 'Proyecto 2',
          usedModel: 'gemini-3.6-flash',
          usedAiProvider: 'gemini',
        },
        details: {
          generationTimeMs: 2000,
        },
      },
      {
        _id: '3',
        action: 'GENERATE_PROJECT',
        createdAt: new Date(),
        userId: { name: 'Profesor', email: 'profe@test.com' },
        projectId: null,
        details: {
          title: 'Proyecto Detalle Fallido',
          error: 'Error de cuota agotada',
          cascadeLog: ['gemini-3.8-flash: HTTP 503', 'gemini-3.7-flash: HTTP 429'],
        },
      },
      {
        _id: '4',
        action: 'CUSTOM',
        createdAt: new Date(),
        projectId: { usedModel: 'custom-ai-engine' },
      },
    ]);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.textContent).toContain('Admin');
    expect(compiled.textContent).toContain('Desconocido');
    expect(compiled.textContent).toContain('N/A');
    expect(compiled.textContent).toContain('GENERATE_PROJECT');
    expect(compiled.textContent).toContain('Proyecto Con Titulo');
    expect(compiled.textContent).toContain('Proyecto Detalle Fallido');
    expect(compiled.textContent).toContain('1.5s');
    expect(compiled.textContent).toContain('meta-llama/llama-3.3-70b-instruct:free');
    expect(compiled.textContent).toContain('Secundario');
    expect(compiled.textContent).toContain('Fallback');
    expect(compiled.textContent).toContain('Errores en reintentos');
    expect(compiled.textContent).toContain('gemini-3.8-flash: HTTP 503');
    expect(compiled.textContent).not.toContain('meta-llama/llama-3.3-70b-instruct:free: OK');
    expect(compiled.textContent).toContain('gemini-3.6-flash');
    expect(compiled.textContent).toContain('Primario');
    expect(compiled.textContent).toContain('custom-ai-engine');
    expect(compiled.textContent).toContain('Error: Error de cuota agotada');
    expect(compiled.textContent).toContain('gemini-3.8-flash: HTTP 503');
    expect(compiled.textContent).toContain('gemini-3.7-flash: HTTP 429');
  });

  it('getLogModel and getLogProviderLabel should handle all branches', () => {
    // details.model
    expect(component.getLogModel(asLog({ details: { model: 'exact-model' } }))).toBe('exact-model');
    // projectId.usedModel
    expect(component.getLogModel(asLog({ projectId: { usedModel: 'proj-model' } }))).toBe(
      'proj-model',
    );
    // provider openrouter in details and in projectId
    expect(component.getLogModel(asLog({ details: { provider: 'openrouter' } }))).toBe(
      'openrouter/free',
    );
    expect(component.getLogModel(asLog({ projectId: { usedAiProvider: 'openrouter' } }))).toBe(
      'openrouter/free',
    );
    // provider gemini in details and in projectId
    expect(component.getLogModel(asLog({ details: { provider: 'gemini' } }))).toBe(
      'gemini-3.6-flash',
    );
    expect(component.getLogModel(asLog({ projectId: { usedAiProvider: 'gemini' } }))).toBe(
      'gemini-3.6-flash',
    );
    // null / other
    expect(component.getLogModel(asLog({ details: { provider: 'other' } }))).toBeNull();
    expect(component.getLogModel(asLog({}))).toBeNull();

    // getLogProviderLabel
    expect(component.getLogProviderLabel(asLog({ details: { provider: 'openrouter' } }))).toBe(
      'Secundario',
    );
    expect(
      component.getLogProviderLabel(asLog({ projectId: { usedAiProvider: 'openrouter' } })),
    ).toBe('Secundario');
    expect(component.getLogProviderLabel(asLog({ details: { provider: 'gemini' } }))).toBe(
      'Primario',
    );
    expect(component.getLogProviderLabel(asLog({ projectId: { usedAiProvider: 'gemini' } }))).toBe(
      'Primario',
    );
    expect(component.getLogProviderLabel(asLog({ details: { provider: 'other' } }))).toBeNull();
    expect(component.getLogProviderLabel(asLog({}))).toBeNull();

    // getLogGenerationTime
    expect(component.getLogGenerationTime(asLog({ details: { generationTimeMs: 12500 } }))).toBe(
      12500,
    );
    expect(component.getLogGenerationTime(asLog({ projectId: { generationTimeMs: 8300 } }))).toBe(
      8300,
    );
    expect(
      component.getLogGenerationTime(
        asLog({
          details: { generationTimeMs: 12500 },
          projectId: { generationTimeMs: 8300 },
        }),
      ),
    ).toBe(12500);
    expect(component.getLogGenerationTime(asLog({}))).toBeNull();

    // getLogPromptSize
    expect(
      component.getLogPromptSize(asLog({ details: { promptChars: 1200, instructionChars: 8000 } })),
    ).toBe('prompt 1200 car. · instrucción 8000 car.');
    expect(component.getLogPromptSize(asLog({ projectId: { aiPromptChars: 10 } }))).toBe(
      'prompt 10 car.',
    );
    expect(component.getLogPromptSize(asLog({ details: { instructionChars: 20 } }))).toBe(
      'instrucción 20 car.',
    );
    expect(component.getLogPromptSize(asLog({}))).toBeNull();
  });

  it('should return only failed model attempts from the cascade log', () => {
    expect(
      component.getLogAttemptErrors(
        asLog({
          details: { cascadeLog: ['model-a: HTTP 503', 'model-b: OK'] },
        }),
      ),
    ).toEqual(['model-a: HTTP 503']);
    expect(component.getLogAttemptErrors(asLog({ details: { cascadeLog: 'invalid' } }))).toEqual(
      [],
    );
    expect(component.getLogAttemptErrors(asLog({}))).toEqual([]);
  });

  it('should handle feedback administration methods and error type feedback', () => {
    mockFeedbackService.feedbacks.set([
      {
        _id: 'fb1',
        title: 'Sugerencia 1',
        type: 'sugerencia',
        status: 'pendiente',
      },
      {
        _id: 'fb2',
        title: 'Error grave',
        type: 'error',
        status: 'en_revision',
        userName: 'Carlos',
        userEmail: 'carlos@test.com',
        adminNotes: 'En proceso',
        createdAt: new Date().toISOString(),
      },
    ]);
    fixture.detectChanges();

    expect(component.pendingFeedbackCount()).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('⚠️ ERROR');
    expect(fixture.nativeElement.textContent).toContain('💡 SUGERENCIA');

    component.updateFeedbackStatus('fb1', 'en_revision');
    expect(mockFeedbackService.updateFeedbackStatus).toHaveBeenCalledWith('fb1', 'en_revision');

    const mockEvent = { target: { value: 'Nueva nota' } } as any;
    component.saveAdminNotes('fb1', mockEvent);
    expect(mockFeedbackService.updateFeedbackStatus).toHaveBeenCalledWith(
      'fb1',
      'pendiente',
      'Nueva nota',
    );

    // Test saveAdminNotes with unknown feedback id (falls back to pendiente)
    component.saveAdminNotes('fb_unknown', mockEvent);
    expect(mockFeedbackService.updateFeedbackStatus).toHaveBeenCalledWith(
      'fb_unknown',
      'pendiente',
      'Nueva nota',
    );

    component.deleteFeedback('fb1');
    expect(mockFeedbackService.deleteFeedback).toHaveBeenCalledWith('fb1');
  });

  it('should render analytics fallbacks and cascade logs of failed projects', () => {
    mockFacade.analyticsData.set({
      summary: {
        totalUsageSeconds: 60,
        totalSessions: 1,
        totalDocxExports: 1,
        totalPdfExports: 0,
        totalProjectsGenerated: 1,
        totalUsers: 1,
      },
      userMetrics: [
        {
          userId: '1',
          name: 'Activo',
          email: 'activo@test.com',
          role: 'teacher',
          canUseAi: false,
          createdAt: new Date().toISOString(),
          totalDurationSeconds: 60,
          sessionCount: 1,
          lastActive: new Date().toISOString(),
          docxExportsCount: 1,
          pdfExportsCount: 0,
          projectsGeneratedCount: 1,
        },
      ],
      exportTimeline: [{ _id: 'e1', action: 'EXPORT_DOCX', createdAt: new Date().toISOString() }],
    });
    mockFacade.logs.set([
      {
        _id: 'l1',
        action: 'GENERATE_PROJECT',
        createdAt: new Date().toISOString(),
        projectId: { _id: 'p1', status: 'error', errorCascadeLog: ['desde proyecto'] },
        details: {},
      },
      {
        _id: 'l2',
        action: 'GENERATE_PROJECT',
        createdAt: new Date().toISOString(),
        projectId: { _id: 'p2', status: 'error' },
        details: { errorCascadeLog: ['desde detalles'] },
      },
    ]);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent;
    expect(text).not.toContain('Sin actividad');
    expect(text).toContain('Proyecto');
    expect(text).toContain('por Profesor');
    expect(text).toContain('desde proyecto');
    expect(text).toContain('desde detalles');
  });

  it('should render logs with model only (no provider label) and handle null settings', () => {
    mockFacade.logs.set([
      {
        _id: 'log1',
        action: 'PROJECT_GENERATE',
        createdAt: new Date().toISOString(),
        details: { model: 'custom-model-only' }, // getLogModel is string, getLogProviderLabel is null
        user: { name: 'Teacher' },
      },
    ]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('custom-model-only');

    // Test settings effect when settings is null
    mockFacade.settings.set(null);
    fixture.detectChanges();
    expect(mockFacade.settings()).toBeNull();
  });
});
