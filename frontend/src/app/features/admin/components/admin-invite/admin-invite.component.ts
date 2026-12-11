import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminFacade } from '../../services/admin.facade';
import { LayoutService } from '../../../../services/layout.service';
import { TranslationService } from '../../../../services/translation.service';

type InviteError = 'adminInviteTaken' | 'adminInviteError';

/**
 * Invita a un docente por correo con un enlace de un solo uso. Muestra el enlace de la última
 * invitación (también de los reenvíos) para copiarlo si el correo no llega.
 */
@Component({
  selector: 'app-admin-invite',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './admin-invite.component.html',
  styleUrl: './admin-invite.component.scss',
})
export class AdminInviteComponent {
  adminFacade = inject(AdminFacade);
  t = inject(TranslationService).t;

  name = signal('');
  email = signal('');
  lang = signal<'es' | 'ca'>(inject(LayoutService).language() === 'catalan' ? 'ca' : 'es');
  sending = signal(false);
  error = signal<InviteError | null>(null);
  copied = signal(false);

  /** Aviso del último envío, con el correo del invitado. */
  resultText = computed(() => {
    const result = this.adminFacade.lastInvite();
    if (!result) return '';
    const text = result.mailSent ? this.t().adminInviteSent : this.t().adminInviteNotSent;
    return text.replace('{email}', result.user.email);
  });

  submit() {
    if (this.sending() || !this.name().trim() || !this.email().trim()) return;
    this.sending.set(true);
    this.error.set(null);
    this.copied.set(false);
    this.adminFacade.inviteUser(this.name().trim(), this.email().trim(), this.lang()).subscribe({
      next: () => {
        this.sending.set(false);
        this.name.set('');
        this.email.set('');
      },
      error: (err) => {
        this.sending.set(false);
        this.error.set(err.status === 409 ? 'adminInviteTaken' : 'adminInviteError');
      },
    });
  }

  async copyLink(link: string) {
    await navigator.clipboard.writeText(link);
    this.copied.set(true);
  }
}
