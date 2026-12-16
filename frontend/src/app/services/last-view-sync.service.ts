import { Injectable, effect, inject, untracked } from '@angular/core';
import { AuthFacade } from '../features/auth/services/auth.facade';
import { LayoutService } from './layout.service';
import { LastViewService } from './last-view.service';
import { type AppView, TRANSIENT_VIEWS } from './view-route';
import { userViewKey } from './view-memory';

/**
 * Sincroniza la última pantalla con el backend. Al iniciar sesión (o al abrir la aplicación sin
 * pantalla en la URL) pide la del usuario, que pudo cambiar en otro dispositivo; después guarda
 * cada cambio de pantalla. Mientras espera la respuesta no guarda nada, para no pisarla.
 * Lo instancia `AppSessionService`.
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
      const view = this.layout.currentView();
      untracked(() => this.ready && this.save(view));
    });
  }

  private onUserChange(owner: string | null): void {
    const first = this.firstUser;
    this.firstUser = false;
    if (owner === this.owner) return;
    this.owner = owner;
    this.session++;
    this.ready = false;
    if (!owner) return;
    // Al recargar, la pantalla de la URL manda sobre la guardada
    if (first && this.layout.openedFromUrl) this.ready = true;
    else this.fetch();
  }

  /** La pantalla del servidor solo se aplica si el usuario no se ha movido mientras llegaba. */
  private fetch(): void {
    const session = this.session;
    const before = this.layout.currentView();
    const done = (view: AppView | null) => {
      if (this.session !== session) return;
      this.ready = true;
      const current = this.layout.currentView();
      if (current !== before) this.save(current);
      else if (view && view !== current) this.layout.restoreView(view);
    };
    this.api.load().subscribe({ next: done, error: () => done(null) });
  }

  private save(view: AppView): void {
    if (!this.owner || TRANSIENT_VIEWS.includes(view)) return;
    this.api.save(view).subscribe({ error: () => undefined });
  }
}
