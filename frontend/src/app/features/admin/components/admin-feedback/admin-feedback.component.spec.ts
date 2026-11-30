import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import { AdminFeedbackComponent } from './admin-feedback.component';
import { FeedbackService } from '../../../feedback/services/feedback.service';
import { LayoutService } from '../../../../services/layout.service';

const FEEDBACKS = [
  { _id: 'fb1', title: 'Sugerencia 1', type: 'sugerencia', status: 'pendiente' },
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
];

describe('AdminFeedbackComponent', () => {
  let fixture: ComponentFixture<AdminFeedbackComponent>;
  let component: AdminFeedbackComponent;
  let service: any;
  const el = () => fixture.nativeElement as HTMLElement;

  // LayoutService guarda el idioma en localStorage: no debe pasar a otros archivos de tests
  afterEach(() => localStorage.removeItem('pai_lang'));

  beforeEach(async () => {
    localStorage.removeItem('pai_lang');
    service = {
      feedbacks: signal<any[]>(FEEDBACKS),
      loadFeedbacks: vi.fn().mockReturnValue(of([])),
      updateFeedbackStatus: vi.fn().mockReturnValue(of({})),
      deleteFeedback: vi.fn().mockReturnValue(of({})),
    };
    await TestBed.configureTestingModule({
      imports: [AdminFeedbackComponent],
      providers: [{ provide: FeedbackService, useValue: service }],
    }).compileComponents();
    fixture = TestBed.createComponent(AdminFeedbackComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('carga el buzón, cuenta los pendientes y distingue errores de sugerencias', () => {
    expect(service.loadFeedbacks).toHaveBeenCalled();
    expect(component.pendingCount()).toBe(1);
    expect(el().textContent).toContain('(1 pendientes)');
    expect(el().textContent).toContain('⚠️ ERROR');
    expect(el().textContent).toContain('💡 SUGERENCIA');
    expect(el().querySelectorAll('.admin-feedback__item--error')).toHaveLength(1);
  });

  it('recarga, cambia el estado, guarda notas y borra desde la vista', () => {
    (el().querySelector('.admin-feedback__header button') as HTMLButtonElement).click();
    expect(service.loadFeedbacks).toHaveBeenCalledTimes(2);

    const select = el().querySelector('.admin-feedback__status') as HTMLSelectElement;
    select.value = 'resuelto';
    select.dispatchEvent(new Event('change'));
    expect(service.updateFeedbackStatus).toHaveBeenCalledWith('fb1', 'resuelto');

    const notes = el().querySelectorAll('.admin-feedback__notes')[1] as HTMLInputElement;
    notes.value = 'Nueva nota';
    notes.dispatchEvent(new Event('blur'));
    expect(service.updateFeedbackStatus).toHaveBeenCalledWith('fb2', 'en_revision', 'Nueva nota');

    (el().querySelector('.admin-feedback__delete') as HTMLButtonElement).click();
    expect(service.deleteFeedback).toHaveBeenCalledWith('fb1');
  });

  it('una nota de un elemento desconocido se guarda como pendiente', () => {
    component.saveAdminNotes('otro', { target: { value: 'x' } } as any);
    expect(service.updateFeedbackStatus).toHaveBeenCalledWith('otro', 'pendiente', 'x');
  });

  it('si falla la carga no rompe la vista y sin elementos lo indica', () => {
    service.loadFeedbacks.mockReturnValue(throwError(() => new Error('x')));
    component.reload();
    service.feedbacks.set([]);
    fixture.detectChanges();
    expect(el().textContent).toContain('No hay sugerencias o reportes recibidos aún.');
  });

  it('se traduce al catalán', () => {
    TestBed.inject(LayoutService).language.set('catalan');
    fixture.detectChanges();
    expect(el().textContent).toContain('Bústia de suggeriments');
    expect(el().textContent).toContain('💡 SUGGERIMENT');
    expect(el().textContent).toContain('En revisió');
  });
});
