import { describe, it, expect, beforeEach, vi } from 'vitest';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LayoutService } from './layout.service';
import { AuthFacade } from '../features/auth/services/auth.facade';

const teacher = { _id: 'u1', name: 'Ana', email: 'a@x', role: 'teacher' };
const admin = { _id: 'u2', name: 'Admin', email: 'b@x', role: 'admin' };

describe('LayoutService', () => {
  let service: LayoutService;
  let authFacadeMock: any;

  beforeEach(() => {
    // Clear localStorage before each test
    localStorage.clear();
    // La URL de jsdom persiste entre tests: se parte siempre de la raíz
    window.history.replaceState(null, '', '/');

    authFacadeMock = {
      currentUser: signal<any>(teacher),
      logout: vi.fn(),
    };

    TestBed.configureTestingModule({
      providers: [LayoutService, { provide: AuthFacade, useValue: authFacadeMock }],
    });
  });

  it('should be created with default values', () => {
    service = TestBed.inject(LayoutService);
    expect(service).toBeTruthy();
    expect(service.currentView()).toBe('home');
    expect(service.isMobile()).toBeDefined();
    expect(service.isSidebarCollapsed()).toBe(false);
    expect(service.language()).toBe('castellano');
  });

  it('should load saved view and language from localStorage', () => {
    localStorage.setItem('pai_view:u1', 'generator');
    localStorage.setItem('pai_lang', 'catalan');
    service = TestBed.inject(LayoutService);
    expect(service.currentView()).toBe('generator');
    expect(service.isSidebarCollapsed()).toBe(true);
    expect(service.language()).toBe('catalan');
  });

  it('no recuerda el consentimiento OAuth como última vista, pero lo abre desde la URL con su petición', () => {
    localStorage.setItem('pai_view:u1', 'oauth-consent');
    service = TestBed.inject(LayoutService);
    expect(service.currentView()).toBe('home');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [LayoutService, { provide: AuthFacade, useValue: authFacadeMock }],
    });
    window.history.replaceState(null, '', '/?view=oauth-consent&request=r1');
    service = TestBed.inject(LayoutService);
    expect(service.currentView()).toBe('oauth-consent');
    expect(window.location.search).toBe('?view=oauth-consent&request=r1');
  });

  it('should uncollapse sidebar when saved view is home', () => {
    localStorage.setItem('pai_view:u1', 'home');
    service = TestBed.inject(LayoutService);
    expect(service.currentView()).toBe('home');
    expect(service.isSidebarCollapsed()).toBe(false);
  });

  it('should toggle sidebar', () => {
    service = TestBed.inject(LayoutService);
    expect(service.isSidebarCollapsed()).toBe(false);
    service.toggleSidebar();
    expect(service.isSidebarCollapsed()).toBe(true);
    service.toggleSidebar();
    expect(service.isSidebarCollapsed()).toBe(false);
  });

  it('should switch view and save to localStorage (via effect) and scroll to top', () => {
    service = TestBed.inject(LayoutService);

    // Mock window.scrollTo
    const scrollToSpy = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});

    service.switchView('taller');
    TestBed.flushEffects();

    expect(service.currentView()).toBe('taller');
    expect(service.isSidebarCollapsed()).toBe(true);
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });

    expect(localStorage.getItem('pai_view:u1')).toBe('taller');

    service.switchView('personal');
    TestBed.flushEffects();
    expect(service.currentView()).toBe('personal');
    expect(service.isSidebarCollapsed()).toBe(true);

    service.switchView('feedback');
    TestBed.flushEffects();
    expect(service.currentView()).toBe('feedback');
    expect(service.isSidebarCollapsed()).toBe(true);

    service.switchView('home');
    TestBed.flushEffects();
    expect(service.currentView()).toBe('home');
    expect(service.isSidebarCollapsed()).toBe(false);
  });

  describe('historial del navegador', () => {
    beforeEach(() => vi.spyOn(window, 'scrollTo').mockImplementation(() => {}));

    it('refleja la vista guardada en la URL al arrancar sin añadir entradas', () => {
      localStorage.setItem('pai_view:u1', 'history');
      const length = window.history.length;
      service = TestBed.inject(LayoutService);
      expect(window.location.search).toBe('?view=history');
      expect(window.history.length).toBe(length);
    });

    it('la URL manda sobre la vista guardada y pide el proyecto del taller', () => {
      localStorage.setItem('pai_view:u1', 'home');
      window.history.replaceState(null, '', '/?view=taller&project=p1');
      service = TestBed.inject(LayoutService);
      expect(service.currentView()).toBe('taller');
      expect(service.isSidebarCollapsed()).toBe(true);
      expect(service.requestedProject()).toBe('p1');
    });

    it('al normalizar la URL conserva el enlace de invitación para el formulario de acceso', () => {
      window.history.replaceState(null, '', '/?invitacion=tok');
      service = TestBed.inject(LayoutService);
      expect(window.location.search).toBe('?view=home&invitacion=tok');
      // El token cerraría la sesión de los AuthFacade de los siguientes archivos de tests
      window.history.replaceState(null, '', '/');
    });

    it('acepta los enlaces antiguos ?project=<id>', () => {
      window.history.replaceState(null, '', '/?project=p7');
      service = TestBed.inject(LayoutService);
      expect(service.currentView()).toBe('taller');
      expect(service.requestedProject()).toBe('p7');
      expect(window.location.search).toBe('?view=taller&project=p7');
    });

    it('añade una entrada por cada cambio de pantalla, sin duplicar la actual', () => {
      service = TestBed.inject(LayoutService);
      const length = window.history.length;

      service.switchView('history');
      service.switchView('taller', 'p1');
      service.switchView('taller', 'p1');

      expect(window.location.search).toBe('?view=taller&project=p1');
      expect(window.history.length).toBe(length + 2);
    });

    it('al ir atrás o adelante muestra la pantalla y el proyecto de esa entrada', () => {
      service = TestBed.inject(LayoutService);

      window.history.replaceState(null, '', '/?view=taller&project=p2');
      window.dispatchEvent(new PopStateEvent('popstate'));
      expect(service.currentView()).toBe('taller');
      expect(service.requestedProject()).toBe('p2');

      window.history.replaceState(null, '', '/?view=history');
      window.dispatchEvent(new PopStateEvent('popstate'));
      expect(service.currentView()).toBe('history');
      expect(service.requestedProject()).toBeNull();

      window.history.replaceState(null, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
      expect(service.currentView()).toBe('home');
    });
  });

  describe('última pantalla de cada usuario', () => {
    beforeEach(() => vi.spyOn(window, 'scrollTo').mockImplementation(() => {}));

    it('adopta la clave antigua para el usuario con sesión abierta y la borra', () => {
      localStorage.setItem('pai_view', 'history');
      service = TestBed.inject(LayoutService);
      expect(service.currentView()).toBe('history');
      expect(localStorage.getItem('pai_view')).toBeNull();
      expect(localStorage.getItem('pai_view:u1')).toBe('history');
    });

    it('sin sesión no recuerda la pantalla y descarta la clave antigua', () => {
      authFacadeMock.currentUser.set(null);
      localStorage.setItem('pai_view', 'admin');
      service = TestBed.inject(LayoutService);
      service.switchView('mapa');
      expect(service.currentView()).toBe('mapa');
      TestBed.flushEffects();
      expect(localStorage.length).toBe(1); // solo el idioma
    });

    it('al cerrar sesión vuelve al inicio y el siguiente usuario abre su propia pantalla', () => {
      authFacadeMock.currentUser.set(admin);
      service = TestBed.inject(LayoutService);
      service.switchView('taller', 'p1');
      service.switchView('admin');
      TestBed.flushEffects();

      authFacadeMock.currentUser.set(null);
      TestBed.flushEffects();
      expect(service.currentView()).toBe('home');
      expect(window.location.search).toBe('?view=home');

      localStorage.setItem('pai_view:u1', 'generator');
      authFacadeMock.currentUser.set(teacher);
      TestBed.flushEffects();
      expect(service.currentView()).toBe('generator');
      expect(service.requestedProject()).toBeNull();
      expect(window.location.search).toBe('?view=generator');
      expect(localStorage.getItem('pai_view:u2')).toBe('admin');
    });

    it('un usuario sin pantalla guardada empieza en el inicio', () => {
      authFacadeMock.currentUser.set(null);
      service = TestBed.inject(LayoutService);
      service.switchView('history');
      authFacadeMock.currentUser.set(teacher);
      TestBed.flushEffects();
      expect(service.currentView()).toBe('home');
    });

    it('no abre la administración a quien no es administrador', () => {
      localStorage.setItem('pai_view:u1', 'admin');
      window.history.replaceState(null, '', '/?view=admin');
      service = TestBed.inject(LayoutService);
      expect(service.currentView()).toBe('home');
      expect(window.location.search).toBe('?view=home');

      window.history.replaceState(null, '', '/?view=admin');
      window.dispatchEvent(new PopStateEvent('popstate'));
      expect(service.currentView()).toBe('home');
    });

    it('indica si se abrió con pantalla en la URL', () => {
      service = TestBed.inject(LayoutService);
      expect(service.openedFromUrl).toBe(false);
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [LayoutService, { provide: AuthFacade, useValue: authFacadeMock }],
      });
      window.history.replaceState(null, '', '/?view=mapa');
      expect(TestBed.inject(LayoutService).openedFromUrl).toBe(true);
    });

    it('restaura la pantalla del servidor si el usuario puede verla', () => {
      service = TestBed.inject(LayoutService);
      service.switchView('taller', 'p1');
      service.restoreView('admin');
      expect(service.currentView()).toBe('taller');
      service.restoreView('history');
      expect(service.currentView()).toBe('history');
      expect(window.location.search).toBe('?view=history');
      expect(localStorage.getItem('pai_view:u1')).toBe('history');
    });

    it('refleja el proyecto del taller de la URL, la navegación y el historial', () => {
      window.history.replaceState(null, '', '/?view=taller&project=p1');
      service = TestBed.inject(LayoutService);
      expect(service.currentProject()).toBe('p1');

      service.switchView('taller', 'p2');
      expect(service.currentProject()).toBe('p2');
      service.switchView('history');
      expect(service.currentProject()).toBeNull();

      window.history.replaceState(null, '', '/?view=taller&project=p3');
      window.dispatchEvent(new PopStateEvent('popstate'));
      expect(service.currentProject()).toBe('p3');
    });

    it('restaura el taller con su proyecto y descarta el proyecto en otras pantallas', () => {
      service = TestBed.inject(LayoutService);
      service.restoreView('taller', 'p9');
      expect(service.currentProject()).toBe('p9');
      expect(service.requestedProject()).toBe('p9');
      expect(window.location.search).toBe('?view=taller&project=p9');

      service.restoreView('mapa', 'p9');
      expect(service.currentProject()).toBeNull();
      expect(service.requestedProject()).toBeNull();
      expect(window.location.search).toBe('?view=mapa');
    });

    it('sale de la administración si el usuario pierde el rol de administrador', () => {
      authFacadeMock.currentUser.set(admin);
      service = TestBed.inject(LayoutService);
      service.switchView('admin');
      TestBed.flushEffects();
      authFacadeMock.currentUser.set({ ...admin, role: 'teacher' });
      TestBed.flushEffects();
      expect(service.currentView()).toBe('home');

      service.switchView('history');
      authFacadeMock.currentUser.set({ ...admin, name: 'Otro nombre' });
      TestBed.flushEffects();
      expect(service.currentView()).toBe('history');
    });
  });

  it('should call authService.logout when logout is called', () => {
    service = TestBed.inject(LayoutService);
    service.logout();
    expect(authFacadeMock.logout).toHaveBeenCalled();
  });
});
