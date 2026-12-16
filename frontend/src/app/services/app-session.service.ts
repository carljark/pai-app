import { Injectable, effect, inject, untracked } from '@angular/core';
import { LayoutService } from './layout.service';
import { TelemetryService } from './telemetry.service';
import { NivelesService } from './niveles.service';
import { LastViewSyncService } from './last-view-sync.service';
import { AuthFacade } from '../features/auth/services/auth.facade';
import { CurriculumFacade } from '../features/curriculum/services/curriculum.facade';
import { ProjectsFacade } from '../features/projects/services/projects.facade';

/**
 * Efectos de sesión: al iniciar sesión carga currículo, niveles e historial y arranca la
 * telemetría; recarga las CE de la ESO/PDC al cambiar de nivel, curso o idioma, y registra
 * la pantalla actual, que también se sincroniza con el backend. Lo instancia `AppFacade`.
 */
@Injectable({ providedIn: 'root' })
export class AppSessionService {
  private layout = inject(LayoutService);
  private auth = inject(AuthFacade);
  private curriculum = inject(CurriculumFacade);
  private projects = inject(ProjectsFacade);
  private telemetry = inject(TelemetryService);
  private niveles = inject(NivelesService);

  constructor() {
    inject(LastViewSyncService);
    this.initAuthEffect();
    this.initEsoCurriculumEffect();
    this.initViewEffect();
  }

  private initAuthEffect(): void {
    effect(() => {
      const user = this.auth.currentUser();
      const lang = this.layout.language();
      if (user) {
        this.telemetry.startTracking();
        this.curriculum.loadRas(lang);
        untracked(() => {
          this.niveles.load();
          this.projects.loadHistory();
        });
      } else {
        this.telemetry.stopTracking();
      }
    });
  }

  /** Las CE de la ESO y del PDC dependen del curso: se recargan al cambiar de nivel, curso o idioma. */
  private initEsoCurriculumEffect(): void {
    effect(() => {
      const user = this.auth.currentUser();
      const lang = this.layout.language();
      const curso = this.curriculum.curso();
      const tipoNivel = this.curriculum.tipoNivel();
      if (!user) return;
      if (tipoNivel === 'ESO_ORDINARIA') {
        untracked(() => this.curriculum.loadEsoCes(lang, curso));
      } else if (!this.curriculum.usaRa()) {
        untracked(() => this.curriculum.loadCes(lang, curso));
      }
    });
  }

  private initViewEffect(): void {
    effect(() => {
      const view = this.layout.currentView();
      untracked(() => this.telemetry.setCurrentPage(view));
    });
  }
}
