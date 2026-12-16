import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { type AppView, isAppView } from './view-route';
import { deviceId } from './view-memory';

/** Última pantalla guardada en el servidor, con el navegador que la guardó y cuándo. */
export interface RemoteLastView {
  view: AppView | null;
  device: string | null;
  updatedAt: string | null;
}

interface LastViewResponse {
  view: string | null;
  device?: string | null;
  updatedAt?: string | null;
}

const toRemote = (res: LastViewResponse): RemoteLastView => ({
  view: isAppView(res.view) ? res.view : null,
  device: res.device ?? null,
  updatedAt: res.updatedAt ?? null,
});

/** Última pantalla del usuario guardada en el backend, común a todos sus dispositivos. */
@Injectable({ providedIn: 'root' })
export class LastViewService {
  private http = inject(HttpClient);
  private apiUrl = '/api/users/me/last-view';

  load(): Observable<RemoteLastView> {
    return this.http.get<LastViewResponse>(this.apiUrl).pipe(map(toRemote));
  }

  save(view: AppView): Observable<RemoteLastView> {
    return this.http
      .put<LastViewResponse>(this.apiUrl, { view, device: deviceId() })
      .pipe(map(toRemote));
  }
}
