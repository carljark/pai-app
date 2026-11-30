import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { AdminLogsComponent } from './admin-logs.component';
import { AdminFacade } from '../../services/admin.facade';
import { ProjectsFacade } from '../../../projects/services/projects.facade';
import { ActivityLog } from '../../models/admin.model';
import { LayoutService } from '../../../../services/layout.service';

// Los tests usan logs parciales
const asLog = (l: object) => l as ActivityLog;

const LOGS = [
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
      promptChars: 100,
      cascadeLog: ['gemini-3.8-flash: HTTP 503', 'meta-llama/llama-3.3-70b-instruct:free: OK'],
    },
  },
  {
    _id: '2',
    action: 'GENERATE_PROJECT',
    createdAt: new Date(),
    userId: null,
    projectId: { title: 'Proyecto 2', usedModel: 'gemini-3.6-flash', usedAiProvider: 'gemini' },
    details: { generationTimeMs: 2000 },
  },
  {
    _id: '3',
    action: 'GENERATE_PROJECT',
    createdAt: new Date(),
    userId: { name: 'Profesor', email: 'profe@test.com' },
    projectId: null,
    details: { title: 'Proyecto Detalle Fallido', error: 'Error de cuota agotada' },
  },
  {
    _id: '4',
    action: 'GENERATE_PROJECT',
    createdAt: new Date(),
    projectId: { _id: 'p1', status: 'error', errorCascadeLog: ['desde proyecto'] },
    details: {},
  },
  {
    _id: '5',
    action: 'GENERATE_PROJECT',
    createdAt: new Date(),
    projectId: { _id: 'p2', status: 'error' },
    details: { errorCascadeLog: ['desde detalles'] },
  },
];

describe('AdminLogsComponent', () => {
  let fixture: ComponentFixture<AdminLogsComponent>;
  let component: AdminLogsComponent;
  let facade: any;
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  // LayoutService guarda el idioma en localStorage: no debe pasar a otros archivos de tests
  afterEach(() => localStorage.removeItem('pai_lang'));

  beforeEach(async () => {
    localStorage.removeItem('pai_lang');
    facade = { logs: signal<any[]>(LOGS), loadLogs: vi.fn() };
    await TestBed.configureTestingModule({
      imports: [AdminLogsComponent],
      providers: [
        { provide: AdminFacade, useValue: facade },
        {
          provide: ProjectsFacade,
          useValue: {
            defaultModelForProvider: (p: string) =>
              p === 'gemini' ? 'gemini-3.6-flash' : p === 'openrouter' ? 'openrouter/free' : '',
          },
        },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AdminLogsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('carga y recarga los registros', () => {
    expect(facade.loadLogs).toHaveBeenCalledTimes(1);
    (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
    expect(facade.loadLogs).toHaveBeenCalledTimes(2);
  });

  it('muestra usuario, acción, modelo, tiempos y errores de cada registro', () => {
    for (const expected of [
      'Admin',
      'Desconocido',
      'N/A',
      'Proyecto Con Titulo',
      'Proyecto Detalle Fallido',
      '1.5s',
      'meta-llama/llama-3.3-70b-instruct:free',
      'Secundario',
      'Primario',
      'Fallback',
      'prompt 100 car.',
      'Errores en reintentos',
      'gemini-3.8-flash: HTTP 503',
      'Error: Error de cuota agotada',
      'desde proyecto',
      'desde detalles',
    ]) {
      expect(text()).toContain(expected);
    }
    expect(text()).not.toContain('meta-llama/llama-3.3-70b-instruct:free: OK');
  });

  it('sin registros lo indica', () => {
    facade.logs.set([]);
    fixture.detectChanges();
    expect(text()).toContain('No hay actividad registrada aún.');
  });

  it('getLogModel y getLogProviderLabel cubren todos los casos', () => {
    expect(component.getLogModel(asLog({ details: { model: 'm' } }))).toBe('m');
    expect(component.getLogModel(asLog({ projectId: { usedModel: 'p' } }))).toBe('p');
    expect(component.getLogModel(asLog({ details: { provider: 'openrouter' } }))).toBe(
      'openrouter/free',
    );
    expect(component.getLogModel(asLog({ projectId: { usedAiProvider: 'gemini' } }))).toBe(
      'gemini-3.6-flash',
    );
    expect(component.getLogModel(asLog({ details: { provider: 'other' } }))).toBeNull();
    expect(component.getLogModel(asLog({}))).toBeNull();
    expect(
      component.getLogProviderLabel(asLog({ projectId: { usedAiProvider: 'openrouter' } })),
    ).toBe('Secundario');
    expect(component.getLogProviderLabel(asLog({ details: { provider: 'other' } }))).toBeNull();
  });

  it('getLogGenerationTime, getLogPromptSize y getLogAttemptErrors', () => {
    expect(component.getLogGenerationTime(asLog({ projectId: { generationTimeMs: 8300 } }))).toBe(
      8300,
    );
    expect(component.getLogGenerationTime(asLog({}))).toBeNull();
    expect(
      component.getLogPromptSize(asLog({ details: { promptChars: 1200, instructionChars: 8000 } })),
    ).toBe('prompt 1200 car. · instrucción 8000 car.');
    expect(component.getLogPromptSize(asLog({ projectId: { aiInstructionChars: 20 } }))).toBe(
      'instrucción 20 car.',
    );
    expect(component.getLogPromptSize(asLog({}))).toBeNull();
    expect(component.getLogAttemptErrors(asLog({ details: { cascadeLog: 'x' } }))).toEqual([]);
  });

  it('se traduce al catalán', () => {
    TestBed.inject(LayoutService).language.set('catalan');
    fixture.detectChanges();
    expect(text()).toContain("Registre d'activitat de l'aplicació");
    expect(text()).toContain('Desconegut');
    expect(text()).toContain('Secundari');
    expect(component.getLogPromptSize(asLog({ details: { instructionChars: 5 } }))).toBe(
      'instrucció 5 car.',
    );
  });
});
