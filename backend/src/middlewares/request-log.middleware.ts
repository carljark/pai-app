import crypto from 'crypto';
import mongoose from 'mongoose';
import type { NextFunction, Request, Response } from 'express';
import { RequestLog } from '../models/RequestLog';
import { sanitizeForLog } from '../services/log-sanitizer';
import { actorOf, requestContext } from '../services/request-context';
import { captureResponse, capturedJson, type ResponseCapture } from '../services/response-capture';

/** Cabeceras con las que las herramientas MCP marcan sus llamadas internas a la API. */
export const INTERNAL_SOURCE_HEADER = 'x-plappin-source';
export const PARENT_REQUEST_HEADER = 'x-parent-request-id';
export const REQUEST_ID_HEADER = 'X-Request-Id';

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

const isInternalCall = (req: Request): boolean =>
  req.get(INTERNAL_SOURCE_HEADER) === 'mcp' && LOOPBACK.has(req.socket?.remoteAddress ?? '');

const sourceOf = (req: Request): string => {
  if (req.originalUrl.startsWith('/api/mcp')) return 'mcp';
  if (isInternalCall(req)) return 'mcp-interno';
  return req.originalUrl.startsWith('/api') ? 'web' : 'oauth';
};

const validId = (id: unknown): string | undefined =>
  id !== undefined && id !== null && mongoose.isValidObjectId(id) ? String(id) : undefined;

const projectIdOf = (route: string | undefined, params: Record<string, string> = {}): string | undefined =>
  route?.startsWith('/api/projects/') ? validId(params.id) : undefined;

const filesOf = (req: any): unknown => {
  const files = req.file ? [req.file] : Array.isArray(req.files) ? req.files : Object.values(req.files ?? {}).flat();
  if (files.length === 0) return undefined;
  return files.map((f: any) => ({ campo: f.fieldname, nombre: f.originalname, tipo: f.mimetype, bytes: f.size }));
};

const userFields = (req: Request, res: Response) => {
  const actor = actorOf(req, res);
  return { userId: validId(actor?._id), userEmail: actor?.email, role: actor?.role };
};

const responseFields = (res: Response, capture: ResponseCapture) => ({
  status: res.statusCode,
  response: sanitizeForLog(capturedJson(capture)),
  responseType: String(res.getHeader('content-type') ?? '') || undefined,
  responseBytes: capture.bytes
});

const buildEntry = (req: Request, res: Response, capture: ResponseCapture, requestId: string, startedAt: number) => ({
  requestId,
  parentRequestId: isInternalCall(req) ? req.get(PARENT_REQUEST_HEADER) : undefined,
  ...userFields(req, res),
  source: sourceOf(req),
  method: req.method,
  route: capture.route ?? (req.route ? `${req.baseUrl}${String(req.route.path)}` : undefined),
  path: req.originalUrl.split('?')[0],
  projectId: projectIdOf(capture.route, capture.params),
  params: sanitizeForLog(capture.params ?? req.params),
  query: sanitizeForLog(req.query),
  body: sanitizeForLog(req.body),
  files: filesOf(req),
  ...responseFields(res, capture),
  durationMs: Date.now() - startedAt,
  aborted: !res.writableFinished || undefined,
  ip: req.ip,
  userAgent: req.get('user-agent')
});

const persist = (entry: Record<string, unknown>): void => {
  if (mongoose.connection.readyState !== 1) return; // Sin base de datos (arranque o cierre de tests)
  RequestLog.create(entry).catch((err: Error) => {
    console.error('[RequestLog] No se ha podido guardar el registro de la petición:', err.message);
  });
};

/**
 * Registra todas las peticiones, presentes y futuras: se monta en `server.ts` delante de todas las
 * rutas. Guarda al terminar la respuesta (o al cerrarse la conexión), sin hacer esperar al cliente.
 */
export const requestLog = (req: Request, res: Response, next: NextFunction): void => {
  const requestId = crypto.randomUUID();
  const startedAt = Date.now();
  const capture = captureResponse(req, res);
  res.setHeader(REQUEST_ID_HEADER, requestId);
  let saved = false;
  const save = () => {
    if (saved) return;
    saved = true;
    try {
      persist(buildEntry(req, res, capture, requestId, startedAt));
    } catch (err) {
      console.error('[RequestLog] Error al preparar el registro de la petición:', (err as Error).message);
    }
  };
  res.once('finish', save);
  res.once('close', save);
  requestContext.run({ requestId, req }, next);
};
