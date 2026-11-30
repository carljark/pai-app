import { Component, inject, signal } from '@angular/core';
import { SolicitudesService } from '../../../solicitudes/services/solicitudes.service';
import {
  ActualizarSolicitudDto,
  CicloSolicitado,
  ESTADOS_CICLO,
  ESTADOS_SOLICITUD,
  EstadoCiclo,
  EstadoSolicitud,
} from '../../../solicitudes/models/solicitud.model';
import { TranslationService } from '../../../../services/translation.service';
import { LayoutService } from '../../../../services/layout.service';
import { LocalDatePipe } from '../../../../pipes/local-date.pipe';

type SolicitudesError = 'adminRequestsLoadError' | 'adminRequestsSaveError';

/**
 * Solicitudes de centros para el administrador: estado de cada solicitud y de cada ciclo,
 * número de tarea y notas. Cada cambio se guarda al momento y avisa al docente si cambia el estado.
 */
@Component({
  selector: 'app-admin-solicitudes',
  standalone: true,
  imports: [LocalDatePipe],
  templateUrl: './admin-solicitudes.component.html',
  styleUrl: './admin-solicitudes.component.scss',
})
export class AdminSolicitudesComponent {
  service = inject(SolicitudesService);
  t = inject(TranslationService).t;
  private layout = inject(LayoutService);

  readonly estados = ESTADOS_SOLICITUD;
  readonly estadosCiclo = ESTADOS_CICLO;
  error = signal<SolicitudesError | null>(null);

  constructor() {
    this.cargar();
  }

  cargar() {
    this.service.loadTodas().subscribe({
      next: () => this.error.set(null),
      error: () => this.error.set('adminRequestsLoadError'),
    });
  }

  cambiarEstado(id: string, event: Event) {
    this.guardar(id, { status: this.valor(event) as EstadoSolicitud });
  }

  cambiarNotas(id: string, event: Event) {
    this.guardar(id, { adminNotes: this.valor(event) });
  }

  cambiarEstadoCiclo(id: string, ciclo: CicloSolicitado, event: Event) {
    this.guardar(id, { ciclos: [{ _id: ciclo._id, estado: this.valor(event) as EstadoCiclo }] });
  }

  cambiarTarea(id: string, ciclo: CicloSolicitado, event: Event) {
    this.guardar(id, { ciclos: [{ _id: ciclo._id, tarea: this.valor(event) }] });
  }

  nombreCiclo(ciclo: CicloSolicitado): string {
    if (!ciclo.codigo) return `${this.t().adminOtherCycle} ${ciclo.nombre}`;
    const isCa = this.layout.language() === 'catalan';
    const nombre = (isCa && ciclo.nombre_ca) || ciclo.nombre_es;
    return `${ciclo.etapa} ${nombre} (${ciclo.codigo})`;
  }

  private guardar(id: string, dto: ActualizarSolicitudDto) {
    this.service.actualizar(id, dto).subscribe({
      next: () => this.error.set(null),
      error: () => this.error.set('adminRequestsSaveError'),
    });
  }

  private valor(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement).value;
  }
}
