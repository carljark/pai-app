import { Injectable, signal, effect, inject, untracked } from '@angular/core';
import { AuthFacade } from '../features/auth/services/auth.facade';
import { keepAccessLink } from '../features/auth/services/access-link';
import { AppView, buildViewUrl, parseViewRoute } from './view-route';
import { canOpenView, readSavedView, saveView, userViewKey } from './view-memory';

export type { AppView } from './view-route';

@Injectable({ providedIn: 'root' })
export class LayoutService {
  authService = inject(AuthFacade);

  currentView = signal<AppView>('home');
  isMobile = signal<boolean>(window.innerWidth <= 768);
  isSidebarCollapsed = signal<boolean>(false);
  language = signal<'castellano' | 'catalan'>('castellano');
  /** Proyecto que piden la URL inicial o el historial (atrás/adelante); lo abre `AppFacade`. */
  requestedProject = signal<string | null>(null);
  /** Proyecto del taller que refleja la URL; se guarda con la última pantalla. */
  currentProject = signal<string | null>(null);
  /** La aplicación se abrió con una pantalla en la URL (recarga o enlace). */
  openedFromUrl = false;
  /** Usuario cuya última pantalla se está mostrando y guardando. */
  private viewOwner = userViewKey(this.authService.currentUser());

  constructor() {
    // Cada usuario recupera su propia última pantalla, no la del anterior en el navegador
    const savedView = readSavedView(this.authService.currentUser());
    if (savedView) this.applyView(savedView, false);

    const savedLang = localStorage.getItem('pai_lang');
    if (savedLang === 'catalan' || savedLang === 'castellano') {
      this.language.set(savedLang);
    }

    effect(() => localStorage.setItem('pai_lang', this.language()));
    effect(() => {
      const user = this.authService.currentUser();
      untracked(() => this.onUserChange(userViewKey(user)));
    });

    this.initBrowserHistory();
  }

  /**
   * La URL manda sobre la última vista guardada (enlaces y recargas). La entrada actual del
   * historial se normaliza y se escuchan los botones atrás/adelante del navegador.
   */
  private initBrowserHistory(): void {
    const route = parseViewRoute(window.location.search);
    this.openedFromUrl = !!route;
    if (route && canOpenView(route.view, this.authService.currentUser())) {
      this.applyView(route.view, false, route.project ?? null);
      this.requestedProject.set(route.project ?? null);
    }
    const current =
      route && route.view === this.currentView() ? route : { view: this.currentView() };
    // El enlace de invitación o de recuperación se conserva hasta que lo use el formulario de acceso
    const url = keepAccessLink(buildViewUrl(current, window.location.pathname));
    window.history.replaceState(null, '', url);
    window.addEventListener('popstate', () => this.onPopState());
  }

  /**
   * Al cerrar sesión se vuelve al inicio y al iniciarla se abre la última pantalla de ese
   * usuario. Si solo cambian sus permisos, se sale de la pantalla que ya no puede ver.
   */
  private onUserChange(owner: string | null): void {
    if (owner === this.viewOwner) {
      if (!canOpenView(this.currentView(), this.authService.currentUser())) this.resetView('home');
      return;
    }
    this.viewOwner = owner;
    this.resetView(readSavedView(this.authService.currentUser()) ?? 'home');
  }

  /**
   * Abre la última pantalla guardada en el servidor (otro dispositivo), si el usuario la puede ver.
   * En el taller pide también su proyecto, que se abre si está entre los del usuario.
   */
  restoreView(view: AppView, project: string | null = null): void {
    if (!canOpenView(view, this.authService.currentUser())) return;
    this.resetView(view, view === 'taller' ? project : null);
  }

  /** Muestra la pantalla (con su proyecto, si lo hay) y sustituye la entrada actual del historial. */
  private resetView(view: AppView, project: string | null = null): void {
    this.applyView(view, false, project);
    this.requestedProject.set(project);
    const route = project ? { view, project } : { view };
    window.history.replaceState(null, '', buildViewUrl(route, window.location.pathname));
  }

  /** Atrás/adelante: se muestra la pantalla de esa entrada sin añadir otra al historial. */
  private onPopState(): void {
    const parsed = parseViewRoute(window.location.search);
    // El historial puede conservar pantallas de un usuario anterior (p. ej. la administración)
    const allowed = parsed && canOpenView(parsed.view, this.authService.currentUser());
    const route = allowed ? parsed : { view: 'home' as const };
    this.applyView(route.view, true, route.project ?? null);
    this.requestedProject.set(route.project ?? null);
  }

  toggleSidebar() {
    this.isSidebarCollapsed.update((v) => !v);
  }

  /** Cambia de pantalla y añade una entrada al historial (en el taller, con el proyecto). */
  switchView(view: AppView, project?: string) {
    this.applyView(view, true, project ?? null);
    const url = buildViewUrl(project ? { view, project } : { view }, window.location.pathname);
    if (url !== window.location.pathname + window.location.search) {
      window.history.pushState(null, '', url);
    }
  }

  private applyView(view: AppView, scroll = true, project: string | null = null): void {
    this.currentView.set(view);
    this.currentProject.set(view === 'taller' ? project : null);
    this.isSidebarCollapsed.set(view !== 'home');
    saveView(this.authService.currentUser(), view);
    if (scroll) window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  logout() {
    this.authService.logout();
  }
}
