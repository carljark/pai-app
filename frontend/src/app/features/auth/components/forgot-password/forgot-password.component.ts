import { Component, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthFacade } from '../../services/auth.facade';
import { LayoutService } from '../../../../services/layout.service';
import { TranslationService } from '../../../../services/translation.service';

type ForgotMessage = 'authForgotSent' | 'authForgotError' | 'authForgotTooMany';

/** Pide el enlace para elegir una contraseña nueva, en el idioma de la interfaz. */
@Component({
  selector: 'app-forgot-password',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './forgot-password.component.html',
  styleUrl: './forgot-password.component.scss',
})
export class ForgotPasswordComponent {
  private authFacade = inject(AuthFacade);
  private layout = inject(LayoutService);
  t = inject(TranslationService).t;

  /** Vuelve al inicio de sesión. */
  back = output<void>();

  email = signal('');
  sending = signal(false);
  message = signal<ForgotMessage | null>(null);

  submit() {
    const email = this.email().trim();
    if (!email || this.sending()) return;
    this.sending.set(true);
    this.message.set(null);
    const lang = this.layout.language() === 'catalan' ? 'ca' : 'es';
    this.authFacade.forgotPassword(email, lang).subscribe({
      next: () => this.finish('authForgotSent'),
      error: (err) => this.finish(err.status === 429 ? 'authForgotTooMany' : 'authForgotError'),
    });
  }

  private finish(message: ForgotMessage) {
    this.sending.set(false);
    this.message.set(message);
  }
}
