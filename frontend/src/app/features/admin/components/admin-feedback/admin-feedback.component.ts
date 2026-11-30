import { Component, computed, inject } from '@angular/core';
import { FeedbackService } from '../../../feedback/services/feedback.service';
import { TranslationService } from '../../../../services/translation.service';
import { LocalDatePipe } from '../../../../pipes/local-date.pipe';

/** Buzón de sugerencias y errores que envían los docentes: estado, notas y borrado. */
@Component({
  selector: 'app-admin-feedback',
  standalone: true,
  imports: [LocalDatePipe],
  templateUrl: './admin-feedback.component.html',
  styleUrl: './admin-feedback.component.scss',
})
export class AdminFeedbackComponent {
  feedbackService = inject(FeedbackService);
  t = inject(TranslationService).t;

  readonly statuses = ['pendiente', 'en_revision', 'resuelto', 'descartado'];

  pendingCount = computed(
    () => this.feedbackService.feedbacks().filter((f) => f.status === 'pendiente').length,
  );

  constructor() {
    this.reload();
  }

  reload() {
    this.feedbackService.loadFeedbacks().subscribe({
      error: () => {
        // El servicio ya resetea isLoading en su tap de error
      },
    });
  }

  updateStatus(id: string, event: Event) {
    const status = (event.target as HTMLSelectElement).value;
    this.feedbackService.updateFeedbackStatus(id, status).subscribe();
  }

  saveAdminNotes(id: string, event: Event) {
    const notes = (event.target as HTMLInputElement).value;
    const currentStatus =
      this.feedbackService.feedbacks().find((f) => f._id === id)?.status || 'pendiente';
    this.feedbackService.updateFeedbackStatus(id, currentStatus, notes).subscribe();
  }

  deleteFeedback(id: string) {
    this.feedbackService.deleteFeedback(id).subscribe();
  }
}
