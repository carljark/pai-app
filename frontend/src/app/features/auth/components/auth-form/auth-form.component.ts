import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AuthFacade } from '../../services/auth.facade';
import { LayoutService } from '../../../../services/layout.service';
import { TranslationService } from '../../../../services/translation.service';
import { AccessLink, readAccessLink } from '../../services/access-link';
import { ForgotPasswordComponent } from '../forgot-password/forgot-password.component';
import { SetPasswordComponent } from '../set-password/set-password.component';

type Language = 'castellano' | 'catalan';

/** Mensajes del formulario: se guardan como clave para que cambien con el idioma. */
export type AuthMessage =
  | 'authLoginError'
  | 'authRegisterError'
  | 'authInvalidCredentials'
  | 'authEmailTaken'
  | 'authRegisterSuccess'
  | 'authSessionExpired'
  | 'authAccountDeleted';

@Component({
  selector: 'app-auth-form',
  standalone: true,
  imports: [CommonModule, FormsModule, ForgotPasswordComponent, SetPasswordComponent],
  templateUrl: './auth-form.component.html',
  styleUrl: './auth-form.component.scss',
})
export class AuthFormComponent {
  private authFacade = inject(AuthFacade);
  layout = inject(LayoutService);
  t = inject(TranslationService).t;

  readonly languages: { value: Language; label: string }[] = [
    { value: 'castellano', label: 'Castellano' },
    { value: 'catalan', label: 'Català' },
  ];

  authMode = signal<'login' | 'register' | 'forgot'>('login');
  /** Enlace de invitación o de recuperación con el que se ha abierto la aplicación. */
  accessLink = signal<AccessLink | null>(readAccessLink());
  authForm = signal({ email: '', password: '', name: '' });
  authError = signal<AuthMessage | null>(null);
  successMessage = signal<AuthMessage | null>(null);

  constructor() {
    const sessionEnd = this.authFacade.consumeSessionEnd();
    if (sessionEnd) {
      this.authError.set(sessionEnd === 'deleted' ? 'authAccountDeleted' : 'authSessionExpired');
    }
  }

  setLanguage(language: Language) {
    this.layout.language.set(language);
  }

  /** Al cambiar entre login y registro se descartan los mensajes del modo anterior. */
  toggleMode() {
    this.setMode(this.authMode() === 'login' ? 'register' : 'login');
  }

  setMode(mode: 'login' | 'register' | 'forgot') {
    this.authError.set(null);
    this.successMessage.set(null);
    this.authMode.set(mode);
  }

  submit() {
    if (this.authMode() === 'login') this.login();
    else this.register();
  }

  login() {
    this.authError.set(null);
    this.authFacade
      .login({ email: this.authForm().email, password: this.authForm().password })
      .subscribe({
        error: (err) =>
          this.authError.set(err.status === 400 ? 'authInvalidCredentials' : 'authLoginError'),
      });
  }

  register() {
    this.authError.set(null);
    this.authFacade.register(this.authForm()).subscribe({
      next: () => {
        this.successMessage.set('authRegisterSuccess');
        this.authMode.set('login');
      },
      error: (err) =>
        this.authError.set(err.status === 400 ? 'authEmailTaken' : 'authRegisterError'),
    });
  }
}
