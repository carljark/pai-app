import { TestBed } from '@angular/core/testing';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { LocalDatePipe } from './local-date.pipe';
import { LayoutService } from '../services/layout.service';

// 30 de noviembre de 2026, 17:43 en hora local
const DATE = new Date(2026, 10, 30, 17, 43);

describe('LocalDatePipe', () => {
  let pipe: LocalDatePipe;
  let layout: LayoutService;

  // LayoutService guarda el idioma en localStorage: no debe pasar a otros archivos de tests
  afterEach(() => localStorage.removeItem('pai_lang'));

  beforeEach(() => {
    localStorage.removeItem('pai_lang');
    TestBed.configureTestingModule({ providers: [LocalDatePipe] });
    pipe = TestBed.inject(LocalDatePipe);
    layout = TestBed.inject(LayoutService);
  });

  it('formatea en castellano: día/mes/año y hora de 24 horas', () => {
    expect(pipe.transform(DATE, 'short')).toBe('30/11/26, 17:43');
    expect(pipe.transform(DATE, 'shortDate')).toBe('30/11/26');
    expect(pipe.transform(DATE, 'shortTime')).toBe('17:43');
    expect(pipe.transform(DATE, 'd MMM yyyy')).toBe('30 nov 2026');
    expect(pipe.transform(DATE.toISOString(), 'dd/MM/yyyy')).toBe('30/11/2026');
  });

  it('formatea en catalán cuando ese es el idioma activo', () => {
    layout.language.set('catalan');
    expect(pipe.transform(DATE, 'shortTime')).toBe('17:43');
    expect(pipe.transform(DATE, 'd MMMM yyyy')).toBe('30 de novembre 2026');
    expect(pipe.transform(DATE, 'd MMM yyyy')).toBe('30 de nov. 2026');
  });

  it('sin valor no devuelve nada y por defecto usa el formato medio', () => {
    expect(pipe.transform(null)).toBeNull();
    expect(pipe.transform(undefined)).toBeNull();
    expect(pipe.transform('')).toBeNull();
    expect(pipe.transform(DATE)).toBe('30 nov 2026');
  });
});
