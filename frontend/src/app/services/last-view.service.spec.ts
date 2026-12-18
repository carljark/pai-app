import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LastViewService } from './last-view.service';

describe('LastViewService', () => {
  let service: LastViewService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(LastViewService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('lee la última pantalla y descarta valores que no son pantallas', () => {
    const views: unknown[] = [];
    service.load().subscribe((v) => views.push(v));
    http
      .expectOne('/api/users/me/last-view')
      .flush({
        view: 'taller',
        device: 'd1',
        project: 'p1',
        updatedAt: '2026-12-16T10:00:00.000Z',
      });
    service.load().subscribe((v) => views.push(v));
    http.expectOne('/api/users/me/last-view').flush({ view: 'otra' });
    expect(views).toEqual([
      { view: 'taller', device: 'd1', project: 'p1', updatedAt: '2026-12-16T10:00:00.000Z' },
      { view: null, device: null, project: null, updatedAt: null },
    ]);
  });

  it('guarda la pantalla con PUT y el identificador estable del navegador', () => {
    service.save('taller', 'p1').subscribe();
    service.save('home').subscribe();
    const [first, second] = http.match('/api/users/me/last-view');
    expect(first!.request.method).toBe('PUT');
    expect(first!.request.body).toEqual({
      view: 'taller',
      project: 'p1',
      device: localStorage.getItem('pai_device'),
    });
    expect(second!.request.body.device).toBe(first!.request.body.device);
    expect(second!.request.body.project).toBeNull();
    first!.flush({ view: 'mapa' });
    second!.flush({ view: 'home' });
  });
});
