import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { LastViewService } from './last-view.service';

describe('LastViewService', () => {
  let service: LastViewService;
  let http: HttpTestingController;

  beforeEach(() => {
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
    http.expectOne('/api/users/me/last-view').flush({ view: 'history' });
    service.load().subscribe((v) => views.push(v));
    http.expectOne('/api/users/me/last-view').flush({ view: 'otra' });
    expect(views).toEqual(['history', null]);
  });

  it('guarda la pantalla con PUT', () => {
    service.save('mapa').subscribe();
    const req = http.expectOne('/api/users/me/last-view');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ view: 'mapa' });
    req.flush({ view: 'mapa' });
  });
});
