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
const T1 = '2026-12-16T10:00:00.000Z';
const T2 = '2026-12-16T11:00:00.000Z';
const remote = (
  view: string | null,
  device: string | null = 'movil',
  updatedAt: string | null = T2,
) => ({
  view,
  device,
  updatedAt,
});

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
  const becomeVisible = (state = 'visible') => {
    Object.defineProperty(document, 'visibilityState', { value: state, configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  };

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem('pai_device', 'pc');
    response = new Subject();
    layout = { currentView: signal('home'), openedFromUrl: false, restoreView: vi.fn() };
    auth = { currentUser: signal<any>(null) };
    api = {
      load: vi.fn(() => response),
      save: vi.fn((view: string) => of(remote(view, 'pc', T1))),
    };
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
    response.next(remote('history', 'pc'));
    expect(layout.restoreView).toHaveBeenCalledWith('history');
    expect(sessionStorage.getItem('pai_view_at')).toBe(T2);

    goTo('generator');
    expect(api.save).toHaveBeenCalledWith('generator');
    expect(sessionStorage.getItem('pai_view_at')).toBe(T1);
  });

  it('no guarda nada mientras espera la respuesta y respeta la navegación del usuario', () => {
    start(teacher);
    goTo('taller');
    expect(api.save).not.toHaveBeenCalled();
    response.next(remote('history'));
    expect(layout.restoreView).not.toHaveBeenCalled();
    expect(api.save).toHaveBeenCalledWith('taller');
  });

  it('si el servidor no tiene pantalla, o es la actual, no cambia nada', () => {
    start(teacher);
    response.next(remote(null, null, null));
    expect(sessionStorage.getItem('pai_view_at')).toBe(new Date(0).toISOString());
    layout.currentView.set('history');
    start(other);
    response.next(remote('history'));
    expect(layout.restoreView).not.toHaveBeenCalled();
  });

  describe('pestaña conservada (pantalla en la URL)', () => {
    it('sigue al usuario si cambió de pantalla después en otro navegador', () => {
      sessionStorage.setItem('pai_view_at', T1);
      start(teacher, true);
      response.next(remote('mapa', 'movil', T2));
      expect(layout.restoreView).toHaveBeenCalledWith('mapa');
    });

    it('mantiene la pantalla si el cambio es antiguo o de este mismo navegador', () => {
      sessionStorage.setItem('pai_view_at', T2);
      start(teacher, true);
      response.next(remote('mapa', 'movil', T1));
      becomeVisible();
      response.next(remote('mapa', 'pc', '2026-12-16T12:00:00.000Z'));
      expect(layout.restoreView).not.toHaveBeenCalled();
    });

    it('una pestaña nueva abierta con un enlace respeta el enlace', () => {
      start(teacher, true);
      response.next(remote('mapa', 'movil', T2));
      expect(layout.restoreView).not.toHaveBeenCalled();
      expect(sessionStorage.getItem('pai_view_at')).toBe(T2);
    });
  });

  it('al volver a la pestaña aplica lo que el usuario hizo en otro dispositivo', () => {
    start(teacher);
    response.next(remote(null, null, T1));
    becomeVisible('hidden');
    expect(api.load).toHaveBeenCalledTimes(1);
    becomeVisible();
    expect(api.load).toHaveBeenCalledTimes(2);
    response.next(remote('personal', 'movil', T2));
    expect(layout.restoreView).toHaveBeenCalledWith('personal');
  });

  it('si falla la lectura empieza a guardar igualmente; los fallos al guardar se ignoran', () => {
    api.load.mockReturnValue(throwError(() => new Error('red')));
    api.save.mockReturnValue(throwError(() => new Error('red')));
    start(teacher);
    goTo('feedback');
    expect(api.save).toHaveBeenCalledWith('feedback');
  });

  it('ignora respuestas de sesiones anteriores y no guarda sin sesión ni pantallas de un solo uso', () => {
    start(teacher);
    auth.currentUser.set(null);
    TestBed.flushEffects();
    becomeVisible();
    response.next(remote('history'));
    goTo('oauth-consent');
    goTo('mapa');
    expect(layout.restoreView).not.toHaveBeenCalled();
    expect(api.save).not.toHaveBeenCalled();

    auth.currentUser.set(teacher);
    TestBed.flushEffects();
    response.next(remote(null));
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
