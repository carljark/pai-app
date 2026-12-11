import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AppFacade } from '../../../../app.facade';
import { ProjectsFacade } from '../../../projects/services/projects.facade';
import { AuthFacade } from '../../../auth/services/auth.facade';
import { TranslationService } from '../../../../services/translation.service';
import { LayoutService } from '../../../../services/layout.service';
import { NivelesService } from '../../../../services/niveles.service';
import {
  AppSelectComponent,
  SelectOption,
} from '../../../../components/app-select/app-select.component';
import { HistoryTab, Project, normalizeTipoNivel } from '../../../projects/models/project.model';
import { ProjectTitleComponent } from '../../../projects/components/project-title/project-title.component';
import { AiConnectionComponent } from '../ai-connection/ai-connection.component';
import { LocalDatePipe } from '../../../../pipes/local-date.pipe';
import { projectErrorText } from '../../../notifications/utils/notification-text';

/** Coincidencia de la búsqueda con título, módulos o estado del proyecto. */
function matchesSearch(p: Project, q: string): boolean {
  const title = (p.title || 'Proyecto sin título').toLowerCase();
  const modules = (
    p.modules?.join(', ') ||
    p.generatedContent?.modules?.join(', ') ||
    'Varios'
  ).toLowerCase();
  const status = (p.status || '').toLowerCase();
  return title.includes(q) || modules.includes(q) || status.includes(q);
}

@Component({
  selector: 'app-personal-view',
  standalone: true,
  imports: [
    LocalDatePipe,
    CommonModule,
    FormsModule,
    AppSelectComponent,
    ProjectTitleComponent,
    AiConnectionComponent,
  ],
  styleUrl: './personal-view.component.scss',
  templateUrl: './personal-view.component.html',
})
export class PersonalViewComponent implements OnInit {
  appFacade = inject(AppFacade);
  projectsFacade = inject(ProjectsFacade);
  auth = inject(AuthFacade);
  trans = inject(TranslationService);
  layout = inject(LayoutService);
  niveles = inject(NivelesService);

  /** Opciones del desplegable de nivel: «Todos» y un nivel del catálogo por opción. */
  levelOptions = computed<SelectOption[]>(() => {
    const isCa = this.layout.language() === 'catalan';
    const levels = this.niveles
      .niveles()
      .map((n) => ({ value: n.id, label: this.niveles.nombre(n, isCa) }));
    return [{ value: 'ALL', label: this.trans.t().personalFilterAll }, ...levels];
  });
  levelFilter = signal<'ALL' | HistoryTab>('ALL');
  statusFilter = signal<'ALL' | 'borrador' | 'publicado' | 'error'>('ALL');
  searchQuery = signal<string>('');

  ngOnInit() {
    this.projectsFacade.loadHistory();
  }

  // Métricas
  totalCount = computed(() => this.projectsFacade.myProjects().length);
  draftsCount = computed(
    () => this.projectsFacade.myProjects().filter((p) => p.status === 'borrador').length,
  );
  publishedCount = computed(
    () => this.projectsFacade.myProjects().filter((p) => p.status === 'publicado').length,
  );
  inQueueCount = computed(
    () =>
      this.projectsFacade
        .myProjects()
        .filter((p) => p.status === 'en_cola' || p.status === 'generando').length,
  );

  filteredMyProjects = computed(() => {
    let list = this.projectsFacade.myProjects() || [];
    const levelFilter = this.levelFilter();
    if (levelFilter !== 'ALL') {
      list = list.filter((p) => normalizeTipoNivel(p.tipoNivel) === levelFilter);
    }
    const statusFilter = this.statusFilter();
    if (statusFilter !== 'ALL') list = list.filter((p) => p.status === statusFilter);
    const q = this.searchQuery().toLowerCase().trim();
    if (q) list = list.filter((p) => matchesSearch(p, q));
    return list;
  });

  getDisplayTitle(project: Project): string {
    const isGeneric =
      !project.title ||
      project.title === 'Proyecto Integrador' ||
      project.title === 'Proyecto de ESO' ||
      project.title === 'Proyecto Generado';
    if (isGeneric && project.modules && project.modules.length > 0) {
      return project.modules.join(' + ');
    }
    return project.title || this.trans.t().untitledProject;
  }

  /** Nombre del nivel (ciclo o ESO) del proyecto en el idioma activo. */
  levelLabel(project: Project): string {
    return this.niveles.nombreDe(project.tipoNivel, this.layout.language() === 'catalan');
  }

  /** Error de generación en el idioma activo (traducido por su código). */
  errorText(project: Project): string | null {
    return projectErrorText(project, this.trans.t());
  }

  getAiProviderLabel(project: Project): string | null {
    const p = project.usedAiProvider || project.aiProvider;
    if (p === 'openrouter') return this.trans.t().aiOpenRouter;
    if (p === 'gemini') return this.trans.t().aiGemini;
    if (project.usedModel) {
      return project.usedModel.toLowerCase().includes('gemini')
        ? this.trans.t().aiGemini
        : this.trans.t().aiOpenRouter;
    }
    return null;
  }
}
