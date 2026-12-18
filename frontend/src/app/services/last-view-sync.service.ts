import { Injectable, effect, inject, untracked } from '@angular/core';
import { AuthFacade } from '../features/auth/services/auth.facade';
import { LayoutService } from './layout.service';
import { LastViewService, type RemoteLastView } from './last-view.service';
import { type AppView, TRANSIENT_VIEWS } from './view-route';
import { deviceId, setTabViewMark, tabViewMark, userViewKey } from './view-memory';

/**
 * - `login`: al iniciar sesión o al abrir sin pantalla en la URL, manda la pantalla del servidor.
 * - `resume`: con la pestaña ya abierta (recargada, restaurada o de nuevo visible), solo se aplica
 *   si es más reciente que la que conoce la pestaña y se guardó desde otro navegador.
 */
type SyncMode = 'login' | 'resume';

const EPOCH = new Date(0).toISOString();

/** Pantalla y proyecto del taller: lo que se guarda y se compara con el servidor. */
interface Place {
  view: AppView;
  project: string | null;
}

const samePlace = (a: Place, b: Place) => a.view === b.view && a.project === b.project;

/**
 * Sincroniza la última pantalla con el backend para seguir al usuario entre dispositivos y
 * guarda cada cambio de pantalla. Mientras espera la primera respuesta no guarda nada, para no
 * pisarla. Ver documentation/ultima_pantalla_usuario.md. Lo instancia `AppSessionService`.
 */
@Injectable({ providedIn: 'root' })
export class LastViewSyncService {
  private layout = inject(LayoutService);
  private auth = inject(AuthFacade);
  private api = inject(LastViewService);
  private owner: string | null = null;
  private firstUser = true;
  private ready = false;
  /** Cambia en cada inicio o cierre de sesión: descarta respuestas de sesiones anteriores. */
  private session = 0;

  constructor() {
    effect(() => {
      const owner = userViewKey(this.auth.currentUser());
      untracked(() => this.onUserChange(owner));
    });
    effect(() => {
      const place = this.place();
      untracked(() => this.ready && this.save(place));
    });
    document.addEventListener('visibilitychange', () => this.onVisible());
  }

  private onUserChange(owner: string | null): void {
    const first = this.firstUser;
    this.firstUser = false;
    if (owner === this.owner) return;
    this.owner = owner;
    this.session++;
    this.ready = false;
    if (owner) this.fetch(first && this.layout.openedFromUrl ? 'resume' : 'login');
  }

  /** Al volver a la pestaña se comprueba si el usuario ha seguido en otro dispositivo. */
  private onVisible(): void {
    if (document.visibilityState === 'visible' && this.owner && this.ready) this.fetch('resume');
  }

  private place(): Place {
    return { view: this.layout.currentView(), project: this.layout.currentProject() };
  }

  private fetch(mode: SyncMode): void {
    const session = this.session;
    const before = this.place();
    const done = (remote: RemoteLastView | null) => {
      if (this.session !== session) return;
      const wasReady = this.ready;
      this.ready = true;
      const current = this.place();
      // El usuario se movió mientras llegaba la respuesta: manda su pantalla
      if (!samePlace(current, before)) {
        if (!wasReady) this.save(current);
      } else if (remote) this.apply(mode, remote, current);
    };
    this.api.load().subscribe({ next: done, error: () => done(null) });
  }

  private apply(mode: SyncMode, remote: RemoteLastView, current: Place): void {
    const mark = tabViewMark();
    setTabViewMark(remote.updatedAt ?? EPOCH);
    if (!remote.view || samePlace({ view: remote.view, project: remote.project }, current)) return;
    if (mode === 'login' || this.isNewerElsewhere(remote, mark)) {
      this.layout.restoreView(remote.view, remote.project);
    }
  }

  /**
   * Sin marca, la pestaña se abrió con un enlace: se respeta. Los cambios de otra pestaña del
   * mismo navegador tampoco se aplican, para no arrastrar al usuario entre sus pestañas.
   */
  private isNewerElsewhere(remote: RemoteLastView, mark: string | null): boolean {
    return (
      mark !== null &&
      remote.updatedAt !== null &&
      remote.updatedAt > mark &&
      remote.device !== deviceId()
    );
  }

  private save({ view, project }: Place): void {
    if (!this.owner || TRANSIENT_VIEWS.includes(view)) return;
    this.api.save(view, project).subscribe({
      next: (saved) => setTabViewMark(saved.updatedAt),
      error: () => undefined,
    });
  }
}
