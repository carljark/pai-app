import { Component, inject } from '@angular/core';
import { AdminFacade } from '../../services/admin.facade';
import { AppFacade } from '../../../../app.facade';
import { TranslationService } from '../../../../services/translation.service';
import { LocalDatePipe } from '../../../../pipes/local-date.pipe';
import { LayoutService } from '../../../../services/layout.service';
import { AdminInviteComponent } from '../admin-invite/admin-invite.component';

interface UserSummary {
  _id: string;
  name: string;
  email: string;
}

/** Usuarios registrados: aprobar, cambiar el rol, dar o quitar la IA y eliminar cuentas. */
@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [LocalDatePipe, AdminInviteComponent],
  templateUrl: './admin-users.component.html',
  styleUrl: './admin-users.component.scss',
})
export class AdminUsersComponent {
  adminFacade = inject(AdminFacade);
  private appFacade = inject(AppFacade);
  private layout = inject(LayoutService);
  t = inject(TranslationService).t;

  constructor() {
    this.adminFacade.loadUsers();
  }

  roleLabel(role: string): string {
    return this.t().adminRoles[role] ?? role;
  }

  changeRole(userId: string, newRole: string) {
    this.adminFacade.updateUserRole(userId, newRole).subscribe();
  }

  /** Enlace nuevo por correo; el panel de invitación muestra el resultado para copiarlo. */
  resendInvitation(userId: string) {
    const lang = this.layout.language() === 'catalan' ? 'ca' : 'es';
    this.adminFacade.resendInvitation(userId, lang).subscribe({
      error: () => this.showError(this.t().adminInviteResend, this.t().adminInviteError),
    });
  }

  toggleAiAccess(userId: string, currentStatus: boolean) {
    this.adminFacade.updateUserAi(userId, !currentStatus).subscribe();
  }

  /** Pide confirmación antes de eliminar la cuenta: no se puede deshacer. */
  deleteUser(user: UserSummary) {
    const t = this.t();
    this.appFacade.confirmTitle.set(t.adminDeleteUserTitle);
    this.appFacade.confirmMessage.set(
      t.adminDeleteUserConfirm.replace('{user}', `${user.name} (${user.email})`),
    );
    this.appFacade.confirmAction.set(() => this.confirmDeleteUser(user._id));
    this.appFacade.showConfirmModal.set(true);
  }

  private confirmDeleteUser(userId: string) {
    this.adminFacade.deleteUser(userId).subscribe({
      next: () => this.appFacade.showConfirmModal.set(false),
      error: (err) => {
        this.appFacade.showConfirmModal.set(false);
        this.showError(
          this.t().adminDeleteUserTitle,
          err.error?.error || this.t().adminDeleteUserError,
        );
      },
    });
  }

  private showError(title: string, message: string) {
    this.appFacade.errorTitle.set(title);
    this.appFacade.errorMessage.set(message);
    this.appFacade.showErrorModal.set(true);
  }
}
