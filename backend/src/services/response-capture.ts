import type { Request, Response } from 'express';

/** Bytes de una respuesta JSON que se guardan en memoria para sanearla; más allá solo se cuentan. */
export const CAPTURE_LIMIT_BYTES = 2 * 1024 * 1024;

/** Lo que se sabe de la respuesta: bytes, cuerpo JSON si cabe, y ruta y parámetros que la atendieron. */
export interface ResponseCapture {
  chunks: Buffer[];
  bytes: number;
  overflow: boolean;
  route?: string;
  params?: Record<string, string>;
}

const isJson = (res: Response): boolean => String(res.getHeader('content-type') ?? '').includes('json');

const toBuffer = (chunk: unknown, encoding: unknown): Buffer | null => {
  if (chunk === undefined || chunk === null || typeof chunk === 'function') return null;
  if (Buffer.isBuffer(chunk)) return chunk;
  if (chunk instanceof Uint8Array) return Buffer.from(chunk);
  return Buffer.from(String(chunk), typeof encoding === 'string' ? (encoding as BufferEncoding) : 'utf8');
};

/** Se toma la ruta cuando el controlador responde: después Express ya no la conserva con fiabilidad. */
const snapshotRoute = (capture: ResponseCapture, req: Request): void => {
  if (capture.route !== undefined || !req.route) return;
  capture.route = `${req.baseUrl}${String(req.route.path)}`;
  capture.params = { ...req.params } as Record<string, string>;
};

const collect = (capture: ResponseCapture, req: Request, res: Response, chunk: unknown, encoding: unknown): void => {
  snapshotRoute(capture, req);
  const buffer = toBuffer(chunk, encoding);
  if (!buffer) return;
  capture.bytes += buffer.length;
  if (capture.overflow || !isJson(res)) return;
  if (capture.bytes > CAPTURE_LIMIT_BYTES) {
    capture.overflow = true;
    capture.chunks = [];
    return;
  }
  capture.chunks.push(buffer);
};

/**
 * Envuelve `res.write` y `res.end`, por donde pasa cualquier respuesta (`res.json`, `res.send`,
 * descargas, SSE, servidor MCP), sin alterar lo que recibe el cliente.
 */
export const captureResponse = (req: Request, res: Response): ResponseCapture => {
  const capture: ResponseCapture = { chunks: [], bytes: 0, overflow: false };
  const originalWrite = res.write.bind(res) as (...args: any[]) => boolean;
  const originalEnd = res.end.bind(res) as (...args: any[]) => Response;
  (res as any).write = (chunk: unknown, ...rest: any[]) => {
    collect(capture, req, res, chunk, rest[0]);
    return originalWrite(chunk, ...rest);
  };
  (res as any).end = (chunk?: unknown, ...rest: any[]) => {
    collect(capture, req, res, chunk, rest[0]);
    return originalEnd(chunk, ...rest);
  };
  return capture;
};

/** Cuerpo JSON capturado, o `undefined` si no era JSON, no cabía o no se podía interpretar. */
export const capturedJson = (capture: ResponseCapture): unknown => {
  if (capture.overflow || capture.chunks.length === 0) return undefined;
  try {
    return JSON.parse(Buffer.concat(capture.chunks).toString('utf8'));
  } catch {
    return { noInterpretable: true };
  }
};
