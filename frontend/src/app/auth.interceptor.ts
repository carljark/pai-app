import { inject } from '@angular/core';
import {
  HttpErrorResponse,
  HttpInterceptorFn,
  HttpRequest,
  HttpResponse,
} from '@angular/common/http';
import { catchError, tap, throwError } from 'rxjs';
import { AuthFacade, SessionEndReason } from './features/auth/services/auth.facade';
import { REFRESHED_TOKEN_HEADER } from './features/auth/services/session-token';

/** Un 401 con token enviado (fuera del login) significa que la sesión ya no vale. */
const isSessionRejected = (error: unknown, req: HttpRequest<unknown>, hadToken: boolean) =>
  hadToken &&
  error instanceof HttpErrorResponse &&
  error.status === 401 &&
  !req.url.startsWith('/api/auth/');

/** El backend marca con `ACCOUNT_DELETED` el 401 de una cuenta que se ha eliminado. */
const sessionEndReason = (error: HttpErrorResponse): SessionEndReason =>
  error.error?.code === 'ACCOUNT_DELETED' ? 'deleted' : 'expired';

/**
 * Añade el token de sesión, guarda el que renueva el backend (sesión deslizante) y cierra la
 * sesión cuando el backend lo rechaza, para que el usuario vuelva al login en vez de ver la app vacía.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthFacade);
  const token = localStorage.getItem('pai_token');
  const authReq = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
  return next(authReq).pipe(
    tap((event) => {
      const refreshed = event instanceof HttpResponse && event.headers.get(REFRESHED_TOKEN_HEADER);
      if (refreshed) auth.storeRefreshedToken(refreshed);
    }),
    catchError((error) => {
      if (isSessionRejected(error, req, !!token)) auth.expireSession(sessionEndReason(error));
      return throwError(() => error);
    }),
  );
};
