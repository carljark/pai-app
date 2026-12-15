import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import express from 'express';
import http from 'http';
import type { AddressInfo } from 'net';
import mongoose from 'mongoose';
import { app } from '../server';
import { connectDB, closeDB, clearDB } from './testSetup';
import { createTestUser, waitForRequestLog } from './testUtils';
import { RequestLog } from '../models/RequestLog';
import { ActivityLog } from '../models/ActivityLog';
import { Project } from '../models/Project';
import { HIDDEN, LOG_LIMITS } from '../services/log-sanitizer';
import { REQUEST_ID_HEADER, requestLog } from '../middlewares/request-log.middleware';
import { CAPTURE_LIMIT_BYTES } from '../services/response-capture';
import { uploadMemory } from '../middlewares/upload.middleware';
import { keepRequestContext } from '../services/request-context';

beforeAll(async () => await connectDB());
afterAll(async () => await closeDB());
beforeEach(async () => await clearDB());
afterEach(() => vi.restoreAllMocks());

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** App mínima con el registro delante, como si fueran rutas añadidas en el futuro. */
const futureApp = () => {
  const mini = express();
  mini.use(requestLog);
  mini.use(keepRequestContext(express.json({ limit: '10mb' })));
  return mini;
};

describe('Registro de peticiones', () => {
  it('cada petición queda registrada con su entrada y su salida', async () => {
    const owner = await createTestUser('teacher', 'autora@test.com');
    const project = await new Project({ title: 'Viejo', userId: owner.user._id, status: 'borrador', generatedContent: { rawText: '# A' } }).save();
    const id = project._id.toString();
    const res = await request(app).patch(`/api/projects/${id}/title`).set(auth(owner.token))
      .set('User-Agent', 'Navegador de prueba').send({ title: 'Huerto escolar' });
    expect(res.status).toBe(200);

    const log = await waitForRequestLog({ requestId: res.headers[REQUEST_ID_HEADER.toLowerCase()] });
    expect(log).toMatchObject({
      userEmail: 'autora@test.com', role: 'teacher', source: 'web',
      method: 'PATCH', route: '/api/projects/:id/title', path: `/api/projects/${id}/title`,
      params: { id }, body: { title: 'Huerto escolar' }, status: 200,
      userAgent: 'Navegador de prueba'
    });
    expect(String(log.userId)).toBe(String(owner.user._id));
    expect(String(log.projectId)).toBe(id);
    expect(log.response.title).toBe('Huerto escolar');
    expect(log.responseType).toContain('application/json');
    expect(log.responseBytes).toBeGreaterThan(0);
    expect(log.durationMs).toBeGreaterThanOrEqual(0);
    expect(log.ip).toBeTruthy();
    expect(log.aborted).toBeUndefined();
    // Los eventos que ya existían quedan enlazados sin tocar su controlador
    expect((await ActivityLog.findOne({ action: 'RENAME_PROJECT' }))?.requestId).toBe(log.requestId);
  });

  it('las rutas futuras quedan registradas sin tocar nada', async () => {
    const mini = futureApp();
    mini.post('/api/projects/:id/nueva', (req, res) => { res.json({ ok: true, id: req.params.id }); });
    const id = new mongoose.Types.ObjectId().toString();
    await request(mini).post(`/api/projects/${id}/nueva?vista=1`).send({ dato: 'x' });

    const log = await waitForRequestLog({ path: `/api/projects/${id}/nueva` });
    expect(log).toMatchObject({
      route: '/api/projects/:id/nueva', params: { id }, query: { vista: '1' }, body: { dato: 'x' },
      response: { ok: true, id }, status: 200, source: 'web'
    });
    expect(String(log.projectId)).toBe(id);
  });

  it('también registra las rutas inexistentes y las respuestas de los middlewares', async () => {
    const { token } = await createTestUser('teacher', 'perdida@test.com');
    await request(app).get('/api/no-existe').set(auth(token));
    const missing = await waitForRequestLog({ path: '/api/no-existe' });
    expect(missing).toMatchObject({ method: 'GET', status: 404, userEmail: 'perdida@test.com' });
    expect(missing.route).toBeUndefined();

    await request(app).get('/api/admin/users').set(auth(token));
    const forbidden = await waitForRequestLog({ path: '/api/admin/users' });
    expect(forbidden).toMatchObject({ status: 403, response: { error: 'Requiere permisos de administrador' } });

    await request(app).get('/api/projects');
    expect((await waitForRequestLog({ path: '/api/projects', status: 401 })).userId).toBeUndefined();
  });

  it('los secretos nunca se guardan', async () => {
    await request(app).post('/api/auth/register').send({ name: 'Ana', email: 'ana@test.com', password: 'secreta123' });
    // Las cuentas nuevas quedan pendientes; hay que aprobarla para poder crear tokens
    await mongoose.connection.collection('users').updateOne({ email: 'ana@test.com' }, { $set: { role: 'teacher' } });
    const login = await request(app).post('/api/auth/login').send({ email: 'ana@test.com', password: 'secreta123' });
    expect(login.body.token).toBeTruthy();

    const log = await waitForRequestLog({ path: '/api/auth/login' });
    expect(log.body).toEqual({ email: 'ana@test.com', password: HIDDEN });
    expect(log.response.token).toBe(HIDDEN);
    expect(log.userEmail).toBe('ana@test.com');
    expect(JSON.stringify(log)).not.toContain('secreta123');
    expect(JSON.stringify(log)).not.toContain(login.body.token);

    const created = await request(app).post('/api/users/me/tokens').set(auth(login.body.token)).send({ name: 'Claude' });
    const tokenLog = await waitForRequestLog({ path: '/api/users/me/tokens', method: 'POST' });
    expect(created.body.token).toMatch(/^plp_/);
    expect(tokenLog.response.token).toBe(HIDDEN);
    expect(JSON.stringify(tokenLog)).not.toContain(created.body.token);

    await request(app).get(`/api/no-existe-query?token=${login.body.token}&x=1`);
    expect((await waitForRequestLog({ path: '/api/no-existe-query' })).query).toEqual({ token: HIDDEN, x: '1' });
  });

  it('los textos extensos se sustituyen por una referencia y las listas largas se resumen', async () => {
    const mini = futureApp();
    const projects = Array.from({ length: 120 }, (_, i) => ({ _id: `p${i}`, title: `Proyecto ${i}` }));
    mini.put('/api/projects/:id', (req, res) => { res.json({ _id: req.params.id, rawText: req.body.rawText }); });
    mini.get('/api/lista', (_req, res) => { res.json(projects); });
    const rawText = 'x'.repeat(40000);
    await request(mini).put('/api/projects/abc').send({ rawText });
    await request(mini).get('/api/lista');

    const put = await waitForRequestLog({ path: '/api/projects/abc' });
    expect(put.body.rawText).toMatchObject({ omitido: true, longitud: 40000 });
    expect(put.body.rawText.sha256).toHaveLength(64);
    expect(put.response).toMatchObject({ _id: 'abc', rawText: { omitido: true, longitud: 40000 } });
    expect(put.projectId).toBeUndefined();
    const list = await waitForRequestLog({ path: '/api/lista' });
    expect(list.response.total).toBe(120);
    expect(list.response.ids).toHaveLength(120);
    expect(LOG_LIMITS.maxString).toBe(500);
  });

  it('los archivos se registran por sus metadatos, nunca por su contenido', async () => {
    const mini = futureApp();
    mini.post('/api/sube', uploadMemory.single('file'), (_req, res) => { res.json({ ok: true }); });
    mini.post('/api/sube-varios', uploadMemory.fields([{ name: 'a' }, { name: 'b' }]), (_req, res) => { res.json({ ok: true }); });
    mini.get('/api/baja', (_req, res) => { res.type('application/octet-stream').send(Buffer.from('contenido')); });
    await request(mini).post('/api/sube').attach('file', Buffer.from('docx'), 'a.docx');
    await request(mini).post('/api/sube-varios').attach('a', Buffer.from('1'), 'a.pdf').attach('b', Buffer.from('22'), 'b.pdf');
    await request(mini).get('/api/baja');

    expect((await waitForRequestLog({ path: '/api/sube' })).files).toEqual([{ campo: 'file', nombre: 'a.docx', tipo: expect.any(String), bytes: 4 }]);
    expect((await waitForRequestLog({ path: '/api/sube-varios' })).files.map((f: any) => f.bytes)).toEqual([1, 2]);
    const download = await waitForRequestLog({ path: '/api/baja' });
    expect(download).toMatchObject({ responseType: 'application/octet-stream', responseBytes: 9 });
    expect(download.response).toBeUndefined();
    expect(JSON.stringify(download)).not.toContain('contenido');
  });

  it('las peticiones fallidas también quedan, incluso con un cuerpo JSON inválido', async () => {
    const mini = futureApp();
    mini.get('/api/falla', () => { throw new Error('Fallo'); });
    mini.get('/api/json-roto', (_req, res) => { res.type('json').send('{roto'); });
    await request(mini).get('/api/falla');
    // El cliente de pruebas no debe intentar interpretar el JSON roto
    await request(mini).get('/api/json-roto').buffer(true).parse((res, done) => {
      let text = '';
      res.on('data', (chunk: Buffer) => { text += chunk; });
      res.on('end', () => done(null, text));
    });
    await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{no es json');

    expect((await waitForRequestLog({ path: '/api/falla' })).status).toBe(500);
    expect((await waitForRequestLog({ path: '/api/json-roto' })).response).toEqual({ noInterpretable: true });
    expect((await waitForRequestLog({ path: '/api/auth/login' })).status).toBe(400);
  });

  it('una respuesta JSON enorme se registra solo por su tamaño', async () => {
    const mini = futureApp();
    mini.get('/api/enorme', (_req, res) => { res.json({ datos: 'z'.repeat(CAPTURE_LIMIT_BYTES + 10) }); });
    await request(mini).get('/api/enorme');
    const log = await waitForRequestLog({ path: '/api/enorme' });
    expect(log.response).toBeUndefined();
    expect(log.responseBytes).toBeGreaterThan(CAPTURE_LIMIT_BYTES);
  });

  it('un stream que el cliente cierra queda registrado como interrumpido', async () => {
    const mini = futureApp();
    mini.get('/api/stream', (_req, res) => {
      res.setHeader('Content-Type', 'text/event-stream');
      res.flushHeaders();
      res.write('data: hola\n\n');
    });
    const server: http.Server = await new Promise((resolve) => { const s = mini.listen(0, () => resolve(s)); });
    const port = (server.address() as AddressInfo).port;
    await new Promise<void>((resolve) => {
      const req = http.get(`http://127.0.0.1:${port}/api/stream`, (res) => res.once('data', () => { req.destroy(); resolve(); }));
    });
    const log = await waitForRequestLog({ path: '/api/stream' });
    server.close();
    expect(log).toMatchObject({ aborted: true, responseType: 'text/event-stream' });
    expect(log.response).toBeUndefined();
  });

  it('identifica el origen: servidor MCP, llamadas internas de sus herramientas y OAuth', async () => {
    await request(app).post('/api/mcp').send({});
    expect((await waitForRequestLog({ path: '/api/mcp' })).source).toBe('mcp');

    await request(app).get('/api/interna').set('x-plappin-source', 'mcp').set('x-parent-request-id', 'padre-1');
    expect(await waitForRequestLog({ path: '/api/interna' })).toMatchObject({ source: 'mcp-interno', parentRequestId: 'padre-1' });

    await request(app).get('/.well-known/oauth-authorization-server');
    expect((await waitForRequestLog({ path: '/.well-known/oauth-authorization-server' })).source).toBe('oauth');
  });

  it('un fallo al escribir el registro no afecta a la respuesta', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(RequestLog, 'create').mockRejectedValueOnce(new Error('Mongo caído') as never);
    const res = await request(app).get('/.well-known/oauth-protected-resource');
    expect(res.status).toBe(200);
    await sleep(100);
    expect(errors).toHaveBeenCalledWith(expect.stringContaining('[RequestLog]'), 'Mongo caído');

    const mini = express();
    mini.use(requestLog);
    mini.use((req, _res, next) => {
      Object.defineProperty(req, 'body', { get: () => { throw new Error('Cuerpo ilegible'); } });
      next();
    });
    mini.get('/api/raro', (_req, res) => { res.json({ ok: true }); });
    expect((await request(mini).get('/api/raro')).status).toBe(200);
    await sleep(50);
    expect(errors).toHaveBeenCalledWith(expect.stringContaining('preparar'), 'Cuerpo ilegible');
  });

  it('enlaza los eventos con su petición, solo si son del mismo usuario', async () => {
    const ana = new mongoose.Types.ObjectId();
    const otro = new mongoose.Types.ObjectId();
    const mini = futureApp();
    mini.use((req: any, _res, next) => { req.user = { _id: ana }; next(); });
    mini.post('/api/eventos', async (_req, res) => {
      await ActivityLog.create({ userId: ana, action: 'PROPIO' });
      await ActivityLog.create({ userId: otro, action: 'AJENO' });
      await ActivityLog.create({ action: 'SIN_USUARIO' });
      res.json({ ok: true });
    });
    mini.post('/api/eventos-subida', uploadMemory.single('file'), async (_req, res) => {
      await ActivityLog.create({ userId: ana, action: 'TRAS_SUBIDA' });
      res.json({ ok: true });
    });
    // Con cuerpo JSON: el parser lee el socket y el contexto debe sobrevivir
    const res = await request(mini).post('/api/eventos').send({ dato: 'x'.repeat(5000) });
    const requestId = res.headers[REQUEST_ID_HEADER.toLowerCase()];
    expect((await ActivityLog.findOne({ action: 'PROPIO' }))?.requestId).toBe(requestId);
    expect((await ActivityLog.findOne({ action: 'AJENO' }))?.requestId).toBeUndefined();
    expect((await ActivityLog.findOne({ action: 'SIN_USUARIO' }))?.requestId).toBe(requestId);
    const upload = await request(mini).post('/api/eventos-subida').attach('file', Buffer.alloc(100_000), 'grande.docx');
    expect((await ActivityLog.findOne({ action: 'TRAS_SUBIDA' }))?.requestId).toBe(upload.headers[REQUEST_ID_HEADER.toLowerCase()]);
    await ActivityLog.create({ userId: ana, action: 'FUERA' });
    expect((await ActivityLog.findOne({ action: 'FUERA' }))?.requestId).toBeUndefined();
  });

  it('los registros no caducan: la colección no tiene índice TTL', async () => {
    await RequestLog.init();
    const indexes = await RequestLog.collection.indexes();
    expect(indexes.length).toBeGreaterThan(1);
    expect(indexes.some((index) => index.expireAfterSeconds !== undefined)).toBe(false);
  });
});
