import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { User, AuthResponse, LoginCredentials, RegisterData } from '../models/auth.model';
import { AuthMapper } from '../mappers/auth.mapper';
import { isTokenExpired } from './session-token';

const TOKEN_KEY = 'pai_token';
const USER_KEY = 'pai_user';

@Injectable({ providedIn: 'root' })
export class AuthFacade {
  private http = inject(HttpClient);
  private apiUrl = '/api/auth';

  currentUser = signal<User | null>(null);
  /** La sesión terminó por caducidad (no por un cierre voluntario): el login lo avisa. */
  private sessionExpired = false;

  constructor() {
    const token = localStorage.getItem(TOKEN_KEY);
    if (token && isTokenExpired(token)) {
      this.clearSession();
      this.sessionExpired = true;
      return;
    }
    this.currentUser.set(AuthMapper.fromStorage(localStorage.getItem(USER_KEY)));
  }

  login(credentials: LoginCredentials): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.apiUrl}/login`, credentials).pipe(
      tap((res) => {
        if (res.token) {
          localStorage.setItem(TOKEN_KEY, res.token);
          localStorage.setItem(USER_KEY, AuthMapper.toStorage(res.user));
          this.currentUser.set(res.user);
          this.sessionExpired = false;
        }
      }),
    );
  }

  register(data: RegisterData): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.apiUrl}/register`, data);
  }

  logout() {
    this.clearSession();
  }

  /** Guarda el token renovado por el backend, si sigue habiendo sesión. */
  storeRefreshedToken(token: string) {
    if (localStorage.getItem(TOKEN_KEY)) localStorage.setItem(TOKEN_KEY, token);
  }

  /** El backend rechazó el token: se cierra la sesión y el login mostrará el aviso. */
  expireSession() {
    if (!this.currentUser() && !localStorage.getItem(TOKEN_KEY)) return;
    this.clearSession();
    this.sessionExpired = true;
  }

  /** Devuelve si la sesión caducó y olvida el aviso para no repetirlo. */
  consumeSessionExpired(): boolean {
    const expired = this.sessionExpired;
    this.sessionExpired = false;
    return expired;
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
