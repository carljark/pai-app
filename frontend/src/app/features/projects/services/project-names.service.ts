import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { LayoutService } from '../../../services/layout.service';
import { ProjectsFacade } from './projects.facade';
import { Project } from '../models/project.model';
import { CurriculumResolver, FilterIndex } from '../../history/utils/curriculum-resolver';
import { curriculumTexts, projectModules } from '../../history/utils/history-filter';
import { projectDisplayTitle } from '../../history/utils/project-display-title';

const EMPTY_INDEX: FilterIndex = { modules: [], items: [] };

/**
 * Nombres de los proyectos y de sus módulos en el idioma de la interfaz (tarea 277).
 *
 * El nombre automático se guarda en el idioma en que se generó el proyecto; con el índice
 * bilingüe del currículo se rehace en el idioma activo. Lo usan el historial (también para
 * sus filtros), la vista personal y las notificaciones.
 */
@Injectable({ providedIn: 'root' })
export class ProjectNamesService {
  private http = inject(HttpClient);
  private layout = inject(LayoutService);
  private projects = inject(ProjectsFacade);

  private index = signal<FilterIndex>(EMPTY_INDEX);
  private requested = false;
  readonly resolver = computed(() => new CurriculumResolver(this.index()));
  private isCa = computed(() => this.layout.language() === 'catalan');

  /** Descarga el índice del currículo (el historial lo refresca cada vez que se abre). */
  load(): void {
    this.requested = true;
    this.http.get<FilterIndex>('/api/curriculum/filter-index').subscribe({
      next: (index) => this.index.set(index),
      error: (err) => {
        this.requested = false;
        console.error('Error al cargar el índice del currículo', err);
      },
    });
  }

  /** Descarga el índice solo si aún no se ha pedido. */
  ensureLoaded(): void {
    if (!this.requested) this.load();
  }

  /** Módulos o materias del proyecto en el idioma de la interfaz, en su orden. */
  localizedModules(project: Project): string[] {
    const resolver = this.resolver();
    return projectModules(project).map((m) => resolver.moduleName(project, m, this.isCa()));
  }

  /** Nombre del proyecto en el idioma de la interfaz (ver `projectDisplayTitle`). */
  displayTitle(project: Project): string | null {
    const modules = projectModules(project);
    return projectDisplayTitle(project, modules, this.localizedModules(project), this.isCa());
  }

  /** Textos para buscar el proyecto: nombre mostrado y módulos y RA en los dos idiomas. */
  searchTexts(project: Project): string[] {
    return [this.displayTitle(project) ?? '', ...curriculumTexts(project, this.resolver())];
  }

  /** Nombre del proyecto `id` del historial cargado, o `null` si no está en él. */
  titleById(id: string | null | undefined): string | null {
    const project = id ? this.projects.projectsHistory().find((p) => p._id === id) : undefined;
    return project ? this.displayTitle(project) : null;
  }
}
