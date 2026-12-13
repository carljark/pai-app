import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ProjectNamesService } from './project-names.service';
import { ProjectsFacade } from './projects.facade';
import { LayoutService } from '../../../services/layout.service';
import { FILTER_INDEX, LEVEL } from '../../../testing/filter-index.mock';

const URL = '/api/curriculum/filter-index';

describe('ProjectNamesService', () => {
  let names: ProjectNamesService;
  let http: HttpTestingController;
  let history: ReturnType<typeof signal<any[]>>;

  const project = (overrides: any = {}) => ({
    _id: '1',
    title: 'Pentinats',
    tipoNivel: LEVEL,
    modules: ['Pentinats'],
    ...overrides,
  });
  const language = (value: 'castellano' | 'catalan') =>
    TestBed.inject(LayoutService).language.set(value);

  beforeEach(() => {
    history = signal<any[]>([]);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ProjectsFacade, useValue: { projectsHistory: history } },
      ],
    });
    language('castellano');
    names = TestBed.inject(ProjectNamesService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    language('castellano');
  });

  it('names the project and its modules in the interface language', () => {
    names.ensureLoaded();
    http.expectOne(URL).flush(FILTER_INDEX);
    const catalan = project({
      title: 'Còpia de Pentinats + Anàlisi',
      modules: ['Pentinats', 'Anàlisi', 'Fuera del índice'],
    });
    expect(names.localizedModules(catalan)).toEqual(['Peinados', 'Análisis', 'Fuera del índice']);
    expect(names.displayTitle(project())).toBe('Peinados');
    expect(names.displayTitle(project({ title: 'Mi taller' }))).toBe('Mi taller');

    language('catalan');
    const spanish = project({
      title: 'Copia de Peinados + Análisis',
      modules: ['Peinados', 'Análisis'],
    });
    expect(names.displayTitle(spanish)).toBe('Còpia de Pentinats + Anàlisi');
  });

  it('gives the texts to search the project in both languages', () => {
    names.ensureLoaded();
    http.expectOne(URL).flush(FILTER_INDEX);
    const texts = names.searchTexts(project({ ras: ['Pentina'] }));
    expect(texts).toEqual(['Peinados', 'Peinados', 'Pentinats', 'RA1. Peina', 'RA1. Pentina']);
    expect(names.searchTexts(project({ title: '', modules: [] }))).toEqual(['']);
  });

  it('finds the project of a notification in the loaded history', () => {
    names.ensureLoaded();
    http.expectOne(URL).flush(FILTER_INDEX);
    history.set([project({ _id: 'p1' })]);
    expect(names.titleById('p1')).toBe('Peinados');
    expect(names.titleById('otro')).toBeNull();
    expect(names.titleById(undefined)).toBeNull();
  });

  it('downloads the index once unless it failed or is refreshed', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    names.ensureLoaded();
    http.expectOne(URL).flush('x', { status: 500, statusText: 'Error' });
    expect(spy).toHaveBeenCalled();
    expect(names.displayTitle(project())).toBe('Pentinats');

    names.ensureLoaded();
    http.expectOne(URL).flush(FILTER_INDEX);
    names.ensureLoaded();
    http.expectNone(URL);
    names.load();
    http.expectOne(URL).flush(FILTER_INDEX);
    spy.mockRestore();
  });
});
