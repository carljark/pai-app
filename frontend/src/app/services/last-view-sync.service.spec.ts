import { describe, it, expect, beforeEach, vi } from 'vitest';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { LastViewSyncService } from './last-view-sync.service';
import { LayoutService } from './layout.service';
import { LastViewService } from './last-view.service';
import { AuthFacade } from '../features/auth/services/auth.facade';

const teacher = { _id: 'u1', name: 'Ana', email: 'a@x', role: 'teacher' };
const other = { _id: 'u2', name: 'Bea', email: 'b@x', role: 'teacher' };

describe('LastViewSyncService', () => {
  let layout: any;
  let auth: any;
  let api: any;
  let response: Subject<any>;

  const start = (user: any, openedFromUrl = false) => {
    auth.currentUser.set(user);
    layout.openedFromUrl = openedFromUrl;
    TestBed.inject(LastViewSyncService);
    TestBed.flushEffects();
  };
  const goTo = (view: string) => {
    layout.currentView.set(view);
    TestBed.flushEffects();
  };

  beforeEach(() => {
    response = new Subject();
    layout = { currentView: signal('home'), openedFromUrl: false, restoreView: vi.fn() };
    auth = { currentUser: signal<any>(null) };
    api = { load: vi.fn(() => response), save: vi.fn(() => of({})) };
    TestBed.configureTestingModule({
      providers: [
        { provide: LayoutService, useValue: layout },
        { provide: AuthFacade, useValue: auth },
        { provide: LastViewService, useValue: api },
      ],
    });
  });

  it('al iniciar sesión abre la pantalla guardada en el servidor y después guarda los cambios', () => {
    start(null);
    goTo('mapa');
    expect(api.save).not.toHaveBeenCalled();

    auth.currentUser.set(teacher);
    TestBed.flushEffects();
    expect(api.load).toHaveBeenCalledTimes(1);
    response.next('history');
    expect(layout.restoreView).toHaveBeenCalledWith('history');

    goTo('generator');
    expect(api.save).toHaveBeenCalledWith('generator');
  });

  it('no guarda nada mientras espera la respuesta, para no pisarla', () => {
    start(teacher);
    expect(api.load).toHaveBeenCalled();
    goTo('taller');
    expect(api.save).not.toHaveBeenCalled();
    response.next('history');
    // El usuario se movió: se respeta su pantalla y se guarda
    expect(layout.restoreView).not.toHaveBeenCalled();
    expect(api.save).toHaveBeenCalledWith('taller');
  });

  it('si el servidor no tiene pantalla, o es la actual, no cambia nada', () => {
    start(teacher);
    response.next(null);
    layout.currentView.set('history');
    start(other);
    response.next('history');
    expect(layout.restoreView).not.toHaveBeenCalled();
  });

  it('al recargar con pantalla en la URL no pregunta al servidor y guarda desde el principio', () => {
    start(teacher, true);
    expect(api.load).not.toHaveBeenCalled();
    goTo('personal');
    expect(api.save).toHaveBeenCalledWith('personal');
  });

  it('si falla la lectura empieza a guardar igualmente; los fallos al guardar se ignoran', () => {
    api.load.mockReturnValue(throwError(() => new Error('red')));
    api.save.mockReturnValue(throwError(() => new Error('red')));
    start(teacher);
    goTo('feedback');
    expect(api.save).toHaveBeenCalledWith('feedback');
  });

  it('ignora la respuesta si el usuario ya cerró la sesión y no guarda sin sesión ni pantallas de un solo uso', () => {
    start(teacher);
    auth.currentUser.set(null);
    TestBed.flushEffects();
    response.next('history');
    goTo('oauth-consent');
    goTo('mapa');
    expect(layout.restoreView).not.toHaveBeenCalled();
    expect(api.save).not.toHaveBeenCalled();

    auth.currentUser.set(teacher);
    TestBed.flushEffects();
    response.next(null);
    goTo('oauth-consent');
    expect(api.save).not.toHaveBeenCalled();
  });

  it('un cambio de permisos del mismo usuario no vuelve a preguntar', () => {
    start(teacher);
    auth.currentUser.set({ ...teacher, name: 'Ana María' });
    TestBed.flushEffects();
    expect(api.load).toHaveBeenCalledTimes(1);
  });
});
