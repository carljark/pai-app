import { AsyncLocalStorage, AsyncResource } from 'node:async_hooks';

/** Contexto de la petición en curso, disponible en todo su flujo asíncrono (controladores, servicios, hooks). */
export interface RequestContext {
  requestId: string;
  req: any;
}

export const requestContext = new AsyncLocalStorage<RequestContext>();

/** Petición en curso, o `undefined` fuera de una petición (colas, arranque, migraciones). */
export const currentRequest = (): RequestContext | undefined => requestContext.getStore();

type Middleware = (req: any, res: any, next: (err?: unknown) => void) => unknown;

/**
 * Los middlewares que leen el cuerpo (`express.json`, multer) siguen desde los eventos del socket,
 * fuera del contexto de la petición. Atando su `next` al contexto actual, lo que viene después
 * (controladores, `ActivityLog`) sigue viendo la petición en curso.
 */
export const keepRequestContext = <T extends Middleware>(middleware: T): T =>
  ((req: any, res: any, next: (err?: unknown) => void) => middleware(req, res, AsyncResource.bind(next))) as T;

/** Usuario autenticado de una petición: sesión web, token MCP o el que fija el controlador (login). */
export const actorOf = (req: any, res?: any): any => req?.user ?? req?.mcp?.user ?? res?.locals?.actor;
