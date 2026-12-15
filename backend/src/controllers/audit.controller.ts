import type { Request, Response } from 'express';
import mongoose from 'mongoose';
import { RequestLog } from '../models/RequestLog';
import { ActivityLog } from '../models/ActivityLog';

/**
 * Consulta del registro de actividad (solo administradores). Ver documentation/registro_actividad.md.
 * - `GET /api/admin/audit/requests`: peticiones, sin entrada ni salida (se piden con el detalle).
 * - `GET /api/admin/audit/requests/:id`: una petición completa.
 * - `GET /api/admin/audit/events`: eventos de negocio.
 * - `GET /api/admin/audit/actions`: acciones distintas que existen, para el filtro.
 * - `GET /api/admin/audit/stats`: número de registros y espacio que ocupan.
 */

export const AUDIT_PAGE_SIZE = 50;
const READ_METHODS = ['GET', 'HEAD'];
const SUMMARY_FIELDS = '-params -query -body -files -response';

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const pageOf = (query: Request['query']): number => Math.max(1, Math.floor(Number(query.page)) || 1);

/** Fechas `AAAA-MM-DD`; `to` incluye el día entero. */
const dateRange = (query: Request['query']): Record<string, Date> | undefined => {
  const range: Record<string, Date> = {};
  const from = new Date(text(query.from));
  const to = new Date(text(query.to));
  if (!Number.isNaN(from.getTime())) range.$gte = from;
  if (!Number.isNaN(to.getTime())) range.$lt = new Date(to.getTime() + 24 * 60 * 60 * 1000);
  return Object.keys(range).length > 0 ? range : undefined;
};

const commonFilter = (query: Request['query']): Record<string, unknown> => {
  const filter: Record<string, unknown> = {};
  const userId = text(query.userId);
  if (mongoose.isValidObjectId(userId)) filter.userId = userId;
  if (text(query.requestId)) filter.requestId = text(query.requestId);
  const createdAt = dateRange(query);
  if (createdAt) filter.createdAt = createdAt;
  return filter;
};

export const requestFilter = (query: Request['query']): Record<string, unknown> => {
  const filter = commonFilter(query);
  const method = text(query.method).toUpperCase();
  if (method) filter.method = method;
  else if (query.includeReads !== 'true') filter.method = { $nin: READ_METHODS };
  const route = text(query.route);
  if (route) filter.$or = ['route', 'path'].map((field) => ({ [field]: { $regex: escapeRegex(route), $options: 'i' } }));
  return filter;
};

export const eventFilter = (query: Request['query']): Record<string, unknown> => {
  const filter = commonFilter(query);
  if (text(query.action)) filter.action = text(query.action);
  const projectId = text(query.projectId);
  if (mongoose.isValidObjectId(projectId)) filter.projectId = projectId;
  return filter;
};

const paginated = async (res: Response, page: number, total: Promise<number>, items: Promise<unknown[]>) =>
  res.json({ items: await items, total: await total, page, pageSize: AUDIT_PAGE_SIZE });

export const listRequests = async (req: Request, res: Response) => {
  try {
    const filter = requestFilter(req.query);
    const page = pageOf(req.query);
    const items = RequestLog.find(filter).select(SUMMARY_FIELDS).sort({ createdAt: -1 })
      .skip((page - 1) * AUDIT_PAGE_SIZE).limit(AUDIT_PAGE_SIZE).lean();
    return await paginated(res, page, RequestLog.countDocuments(filter), items);
  } catch {
    return res.status(500).json({ error: 'Error al consultar las peticiones registradas' });
  }
};

export const getRequestEntry = async (req: Request, res: Response) => {
  try {
    const id = String(req.params.id);
    const entry = mongoose.isValidObjectId(id) ? await RequestLog.findById(id).lean() : null;
    if (!entry) return res.status(404).json({ error: 'Registro no encontrado' });
    return res.json(entry);
  } catch {
    return res.status(500).json({ error: 'Error al consultar el registro' });
  }
};

export const listEvents = async (req: Request, res: Response) => {
  try {
    const filter = eventFilter(req.query);
    const page = pageOf(req.query);
    const items = ActivityLog.find(filter).populate('userId', 'name email').populate('projectId', 'title')
      .sort({ createdAt: -1 }).skip((page - 1) * AUDIT_PAGE_SIZE).limit(AUDIT_PAGE_SIZE).lean();
    return await paginated(res, page, ActivityLog.countDocuments(filter), items);
  } catch {
    return res.status(500).json({ error: 'Error al consultar los eventos registrados' });
  }
};

export const listActions = async (_req: Request, res: Response) => {
  try {
    const actions = await ActivityLog.distinct('action');
    return res.json(actions.map(String).sort());
  } catch {
    return res.status(500).json({ error: 'Error al consultar las acciones' });
  }
};

/** Bytes que ocupa la colección en disco; `null` si aún no existe o el servidor no lo informa. */
const storageBytes = async (): Promise<number | null> => {
  try {
    const [stats] = await RequestLog.aggregate([{ $collStats: { storageStats: {} } }]);
    return stats?.storageStats?.storageSize ?? null;
  } catch {
    return null;
  }
};

export const getAuditStats = async (_req: Request, res: Response) => {
  try {
    const [requests, events, bytes] = await Promise.all([
      RequestLog.estimatedDocumentCount(),
      ActivityLog.estimatedDocumentCount(),
      storageBytes()
    ]);
    return res.json({ requests, events, requestStorageBytes: bytes });
  } catch {
    return res.status(500).json({ error: 'Error al consultar el tamaño del registro' });
  }
};
