import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthFacade } from '../../services/auth.facade';
import { AccessLink, clearAccessLinkFromUrl } from '../../services/access-link';
import { TranslationService } from '../../../../services/translation.service';

export const MIN_PASSWORD_LENGTH = 8;

type SetPasswordError =
  'authPasswordTooShort' | 'authPasswordMismatch' | 'authLinkInvalid' | 'authSetPasswordError';

/**
 * Pantalla del enlace de invitación o de recuperación: elige la contraseña y, al guardarla, la
 * sesión queda iniciada y la aplicación se muestra sola (`currentUser`).
 */
@Component({
  selector: 'app-set-password',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './set-password.component.html',
  styleUrl: './set-password.component.scss',
})
export class SetPasswordComponent {
  private authFacade = inject(AuthFacade);
  t = inject(TranslationService).t;

  link = input.required<AccessLink>();
  /** Abandona el enlace y vuelve al inicio de sesión. */
  leave = output<void>();

  password = signal('');
  confirm = signal('');
  saving = signal(false);
  error = signal<SetPasswordError | null>(null);
  isInvite = computed(() => this.link().kind === 'invite');

  submit() {
    if (this.saving()) return;
    const invalid = this.validate();
    this.error.set(invalid);
    if (invalid) return;
    this.saving.set(true);
    const { kind, token } = this.link();
    this.authFacade.completeAccess(kind, token, this.password()).subscribe({
      next: () => clearAccessLinkFromUrl(),
      error: (err) => {
        this.saving.set(false);
        this.error.set(err.status === 400 ? 'authLinkInvalid' : 'authSetPasswordError');
      },
    });
  }

  goToLogin() {
    clearAccessLinkFromUrl();
    this.leave.emit();
  }

  private validate(): SetPasswordError | null {
    if (this.password().length < MIN_PASSWORD_LENGTH) return 'authPasswordTooShort';
    if (this.password() !== this.confirm()) return 'authPasswordMismatch';
    return null;
  }
}
