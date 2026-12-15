/** Registro de actividad (`GET /api/admin/audit/*`). Ver documentation/registro_actividad.md. */

/** Qué se consulta: eventos de negocio o todas las peticiones a la API. */
export type AuditMode = 'events' | 'requests';

export interface AuditFilters {
  userId: string;
  action: string;
  route: string;
  method: string;
  includeReads: boolean;
  from: string;
  to: string;
}

export const EMPTY_AUDIT_FILTERS: AuditFilters = {
  userId: '',
  action: '',
  route: '',
  method: '',
  includeReads: false,
  from: '',
  to: '',
};

export interface AuditPage<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** Evento de negocio, con el usuario y el proyecto poblados (o `null` si ya no existen). */
export interface AuditEvent {
  _id: string;
  action: string;
  userId?: { _id: string; name: string; email: string } | null;
  projectId?: { _id: string; title?: string } | null;
  details?: Record<string, unknown>;
  requestId?: string;
  createdAt: string;
}

/** Petición en la lista: sin entrada ni salida. */
export interface AuditRequestSummary {
  _id: string;
  requestId: string;
  parentRequestId?: string;
  userId?: string;
  userEmail?: string;
  role?: string;
  source?: string;
  method: string;
  route?: string;
  path: string;
  status?: number;
  durationMs?: number;
  responseBytes?: number;
  aborted?: boolean;
  anonymized?: boolean;
  createdAt: string;
}

/** Petición completa, con su entrada y su salida ya saneadas por el backend. */
export interface AuditRequestEntry extends AuditRequestSummary {
  params?: unknown;
  query?: unknown;
  body?: unknown;
  files?: unknown;
  response?: unknown;
  responseType?: string;
  ip?: string;
  userAgent?: string;
}

export interface AuditStats {
  requests: number;
  events: number;
  requestStorageBytes: number | null;
}
