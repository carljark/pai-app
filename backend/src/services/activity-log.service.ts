import { ActivityLog } from '../models/ActivityLog';
import { RequestLog } from '../models/RequestLog';
import { actorOf } from './request-context';

interface ActivityOptions {
  userId?: any;
  projectId?: any;
  details?: Record<string, unknown>;
}

/**
 * Registra un evento de negocio. Nunca lanza: un fallo del registro no debe romper la acción del
 * usuario. El `requestId` lo añade el propio modelo a partir de la petición en curso.
 */
export const logActivity = async (req: any, action: string, options: ActivityOptions = {}): Promise<void> => {
  try {
    await ActivityLog.create({
      userId: options.userId ?? actorOf(req)?._id,
      action,
      projectId: options.projectId,
      details: options.details ?? {}
    });
  } catch (err) {
    console.error(`[ActivityLog] No se ha podido registrar ${action}:`, (err as Error).message);
  }
};

const PERSONAL_REQUEST_FIELDS = { userEmail: 1, ip: 1, userAgent: 1, query: 1, body: 1, files: 1, response: 1 };

/**
 * Derecho de supresión: al eliminar una cuenta se borran de sus registros el correo, la IP, el
 * navegador y los datos enviados y recibidos. Se conservan qué hizo, cuándo y sobre qué ids.
 */
export const anonymizeUserLogs = async (userId: unknown, email: string): Promise<void> => {
  const conditions: Record<string, unknown>[] = [{ userId }];
  if (email) conditions.push({ 'body.email': email });
  const filter: Record<string, unknown> = { $or: conditions };
  await RequestLog.updateMany(filter, { $set: { anonymized: true }, $unset: PERSONAL_REQUEST_FIELDS });
  if (email) await ActivityLog.updateMany({ 'details.email': email }, { $unset: { 'details.email': 1 } });
};
