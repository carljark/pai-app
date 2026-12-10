import { Injectable, signal } from '@angular/core';

export type InfoType = 'info' | 'success';

/**
 * Estado de los modales globales (error, información y confirmación) y del toast temporal.
 * `AppFacade` expone estas mismas signals, que leen `app.html` y los componentes.
 */
@Injectable({ providedIn: 'root' })
export class AppDialogsService {
  errorTitle = signal<string>('Ha ocurrido un error');
  errorMessage = signal<string>('');
  showErrorModal = signal<boolean>(false);

  infoMessage = signal<string>('');
  infoTitle = signal<string>('Información');
  infoType = signal<InfoType>('info');
  showInfoModal = signal<boolean>(false);

  showConfirmModal = signal<boolean>(false);
  confirmTitle = signal<string>('');
  confirmMessage = signal<string>('');
  confirmAction = signal<() => void>(() => {
    // Acción por defecto: no hacer nada hasta que se configure el modal
  });

  queueToastMessage = signal<string | null>(null);
  queueToastRestartToken = signal(0);

  showError(title: string, message: string): void {
    this.errorTitle.set(title);
    this.errorMessage.set(message);
    this.showErrorModal.set(true);
  }

  showInfo(title: string, message: string, type: InfoType = 'info'): void {
    this.infoTitle.set(title);
    this.infoMessage.set(message);
    this.infoType.set(type);
    this.showInfoModal.set(true);
  }

  resetInfo(): void {
    this.showInfoModal.set(false);
    this.infoTitle.set('Información');
    this.infoMessage.set('');
    this.infoType.set('info');
  }

  confirm(title: string, message: string, action: () => void): void {
    this.confirmTitle.set(title);
    this.confirmMessage.set(message);
    this.confirmAction.set(action);
    this.showConfirmModal.set(true);
  }

  /** Muestra el toast temporal de la aplicación (cola de generación, traducciones…). */
  showToast(message: string): void {
    this.queueToastMessage.set(message);
    this.queueToastRestartToken.update((token) => token + 1);
  }

  dismissQueueToast(): void {
    this.queueToastMessage.set(null);
  }
}
