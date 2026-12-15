import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../middlewares/auth.middleware';
import type { ResolvedToken } from '../services/api-token.service';
import { currentRequest } from '../services/request-context';
import { INTERNAL_SOURCE_HEADER, PARENT_REQUEST_HEADER } from '../middlewares/request-log.middleware';

/** Duración del JWT interno con el que las herramientas MCP llaman a la API como el usuario. */
export const INTERNAL_TOKEN_TTL = '5m';

let baseUrlOverride: string | null = null;

/** Los tests apuntan el cliente al puerto efímero en el que escucha la app. */
export const setInternalApiBaseUrl = (url: string | null): void => {
  baseUrlOverride = url;
};

const baseUrl = (): string => baseUrlOverride ?? `http://127.0.0.1:${process.env.PORT || 3000}`;

export interface ApiResponse {
  ok: boolean;
  status: number;
  data: any;
  /** Mensaje de error de la API (`{ error }`) cuando `ok` es `false`. */
  error?: string;
}

export interface InternalApi {
  request(method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', path: string, options?: { query?: Record<string, unknown>; body?: unknown }): Promise<ApiResponse>;
}

const buildUrl = (path: string, query: Record<string, unknown> = {}): string => {
  const url = new URL(path, baseUrl());
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value));
  }
  return url.toString();
};

const parseBody = async (response: Response): Promise<any> => {
  const text = await response.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return text;
  }
};

/** Cabeceras de las llamadas internas; el registro de peticiones las enlaza con la petición MCP. */
const internalHeaders = (token: string): Record<string, string> => {
  const parent = currentRequest()?.requestId;
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    [INTERNAL_SOURCE_HEADER]: 'mcp',
    ...(parent ? { [PARENT_REQUEST_HEADER]: parent } : {})
  };
};

/**
 * Cliente de la API REST de Plappin con la identidad del usuario del token. Las herramientas MCP
 * pasan así por los mismos middlewares y validaciones que la web (permisos, IA, turno de edición…).
 */
export const createInternalApi = (user: ResolvedToken['user']): InternalApi => {
  const token = jwt.sign(
    { _id: user._id, role: user.role, name: user.name, email: user.email, canUseAi: user.canUseAi },
    JWT_SECRET,
    { expiresIn: INTERNAL_TOKEN_TTL }
  );
  return {
    async request(method, path, options = {}) {
      const response = await fetch(buildUrl(path, options.query), {
        method,
        headers: internalHeaders(token),
        ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {})
      });
      const data = await parseBody(response);
      if (response.ok) return { ok: true, status: response.status, data };
      const error = typeof data?.error === 'string' ? data.error : `Error ${response.status}`;
      return { ok: false, status: response.status, data, error };
    }
  };
};
