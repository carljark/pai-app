import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { User, AuthResponse, LoginCredentials, RegisterData } from '../models/auth.model';
import { AuthMapper } from '../mappers/auth.mapper';
import { isTokenExpired, tokenUser } from './session-token';
import { readAccessLink, type AccessLinkKind } from './access-link';

const TOKEN_KEY = 'pai_token';

/** Motivo por el que el backend cerró la sesión: el login muestra un aviso distinto para cada uno. */
export type SessionEndReason = 'expired' | 'deleted';
const USER_KEY = 'pai_user';

/** Solo se sustituye el usuario si cambia algo: `currentUser` dispara recargas en otros servicios. */
const sameUser = (a: User, b: User | null) =>
  !!b &&
  (a._id === b._id || a._id === b.id) &&
  a.name === b.name &&
  a.email === b.email &&
  a.role === b.role &&
  a.canUseAi === b.canUseAi;

@Injectable({ providedIn: 'root' })
export class AuthFacade {
  private http = inject(HttpClient);
  private apiUrl = '/api/auth';

  currentUser = signal<User | null>(null);
  /** La sesión terminó sin un cierre voluntario (caducidad o cuenta eliminada): el login lo avisa. */
  private sessionEnd: SessionEndReason | null = null;

  constructor() {
    // Un enlace de invitación o de recuperación es para otra cuenta o para una sesión nueva
    if (readAccessLink()) this.clearSession();
    const token = localStorage.getItem(TOKEN_KEY);
    if (token && isTokenExpired(token)) {
      this.clearSession();
      this.sessionEnd = 'expired';
      return;
    }
    this.currentUser.set(AuthMapper.fromStorage(localStorage.getItem(USER_KEY)));
  }

  login(credentials: LoginCredentials): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${this.apiUrl}/login`, credentials)
      .pipe(tap((res) => this.startSession(res)));
  }

  /** Pide el enlace de recuperación; el backend responde lo mismo exista o no la cuenta. */
  forgotPassword(email: string, lang: 'es' | 'ca'): Observable<unknown> {
    return this.http.post(`${this.apiUrl}/forgot-password`, { email, lang });
  }

  /** Usa un enlace de invitación o de recuperación para fijar la contraseña e inicia la sesión. */
  completeAccess(kind: AccessLinkKind, token: string, password: string): Observable<AuthResponse> {
    const path = kind === 'invite' ? 'accept-invitation' : 'reset-password';
    return this.http
      .post<AuthResponse>(`${this.apiUrl}/${path}`, { token, password })
      .pipe(tap((res) => this.startSession(res)));
  }

  private startSession(res: AuthResponse) {
    if (!res.token) return;
    localStorage.setItem(TOKEN_KEY, res.token);
    localStorage.setItem(USER_KEY, AuthMapper.toStorage(res.user));
    this.currentUser.set(res.user);
    this.sessionEnd = null;
  }

  register(data: RegisterData): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.apiUrl}/register`, data);
  }

  logout() {
    this.clearSession();
  }

  /**
   * Guarda el token renovado por el backend, si sigue habiendo sesión. El token trae los datos
   * actuales del usuario (rol, permiso de IA, nombre), así que la pantalla se actualiza con ellos.
   */
  storeRefreshedToken(token: string) {
    if (!localStorage.getItem(TOKEN_KEY)) return;
    localStorage.setItem(TOKEN_KEY, token);
    const user = tokenUser(token);
    if (user && !sameUser(user, this.currentUser())) {
      localStorage.setItem(USER_KEY, AuthMapper.toStorage(user));
      this.currentUser.set(user);
    }
  }

  /**
   * Pide al backend que renueve ya el token (aviso SSE de cambio de permisos). El interceptor
   * recoge el token renovado y actualiza el usuario; si la cuenta ya no existe, cierra la sesión.
   */
  syncSession() {
    this.http.get('/api/users/me/session').subscribe({ error: () => undefined });
  }

  /** El backend rechazó el token: se cierra la sesión y el login mostrará el aviso del motivo. */
  expireSession(reason: SessionEndReason = 'expired') {
    if (!this.currentUser() && !localStorage.getItem(TOKEN_KEY)) return;
    this.clearSession();
    this.sessionEnd = reason;
  }

  /** Devuelve por qué terminó la sesión (o `null`) y olvida el aviso para no repetirlo. */
  consumeSessionEnd(): SessionEndReason | null {
    const reason = this.sessionEnd;
    this.sessionEnd = null;
    return reason;
  }

  isAuthenticated(): boolean {
    const token = localStorage.getItem(TOKEN_KEY);
    return !!token && !isTokenExpired(token);
  }

  private clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    this.currentUser.set(null);
  }
}
