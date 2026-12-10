import { describe, it, expect, vi } from 'vitest';
import { AppDialogsService } from './app-dialogs.service';

describe('AppDialogsService', () => {
  it('muestra el modal de error', () => {
    const dialogs = new AppDialogsService();
    dialogs.showError('Título', 'Mensaje');
    expect(dialogs.errorTitle()).toBe('Título');
    expect(dialogs.errorMessage()).toBe('Mensaje');
    expect(dialogs.showErrorModal()).toBe(true);
  });

  it('muestra y restablece el modal de información', () => {
    const dialogs = new AppDialogsService();
    dialogs.showInfo('Hecho', 'Todo bien', 'success');
    expect(dialogs.infoType()).toBe('success');
    expect(dialogs.showInfoModal()).toBe(true);

    dialogs.resetInfo();
    expect(dialogs.showInfoModal()).toBe(false);
    expect(dialogs.infoTitle()).toBe('Información');
    expect(dialogs.infoMessage()).toBe('');
    expect(dialogs.infoType()).toBe('info');
  });

  it('configura el modal de confirmación; la acción por defecto no hace nada', () => {
    const dialogs = new AppDialogsService();
    expect(() => dialogs.confirmAction()()).not.toThrow();

    const action = vi.fn();
    dialogs.confirm('¿Borrar?', 'Seguro', action);
    expect(dialogs.confirmTitle()).toBe('¿Borrar?');
    expect(dialogs.confirmMessage()).toBe('Seguro');
    expect(dialogs.showConfirmModal()).toBe(true);
    dialogs.confirmAction()();
    expect(action).toHaveBeenCalled();
  });

  it('muestra el toast, reinicia su temporizador y lo cierra', () => {
    const dialogs = new AppDialogsService();
    dialogs.showToast('Uno');
    dialogs.showToast('Dos');
    expect(dialogs.queueToastMessage()).toBe('Dos');
    expect(dialogs.queueToastRestartToken()).toBe(2);

    dialogs.dismissQueueToast();
    expect(dialogs.queueToastMessage()).toBeNull();
  });
});
