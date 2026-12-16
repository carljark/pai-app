import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { type AppView, isAppView } from './view-route';

/** Última pantalla del usuario guardada en el backend, común a todos sus dispositivos. */
@Injectable({ providedIn: 'root' })
export class LastViewService {
  private http = inject(HttpClient);
  private apiUrl = '/api/users/me/last-view';

  load(): Observable<AppView | null> {
    return this.http
      .get<{ view: string | null }>(this.apiUrl)
      .pipe(map(({ view }) => (isAppView(view) ? view : null)));
  }

  save(view: AppView): Observable<unknown> {
    return this.http.put(this.apiUrl, { view });
  }
}
