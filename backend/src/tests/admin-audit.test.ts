import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { app } from '../server';
import { connectDB, closeDB, clearDB } from './testSetup';
import { createTestUser } from './testUtils';
import { RequestLog } from '../models/RequestLog';
import { ActivityLog } from '../models/ActivityLog';
import { AUDIT_PAGE_SIZE, eventFilter, requestFilter } from '../controllers/audit.controller';

beforeAll(async () => await connectDB());
afterAll(async () => await closeDB());
beforeEach(async () => await clearDB());
afterEach(() => vi.restoreAllMocks());

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

/** Registros sembrados de un usuario ficticio, para no mezclarse con las peticiones del propio test. */
const seed = async () => {
  const userId = new mongoose.Types.ObjectId();
  const base = { userId, source: 'web', status: 200 };
  await RequestLog.create([
    { ...base, requestId: 'r1', method: 'GET', route: '/api/projects', path: '/api/projects', createdAt: new Date('2026-12-01T10:00:00Z') },
    { ...base, requestId: 'r2', method: 'PUT', route: '/api/projects/:id', path: '/api/projects/p1', body: { title: 'Huerto' }, response: { ok: true }, createdAt: new Date('2026-12-10T10:00:00Z') },
    { ...base, requestId: 'r3', method: 'DELETE', route: '/api/projects/:id', path: '/api/projects/p2', createdAt: new Date('2026-12-14T10:00:00Z') }
  ]);
  await ActivityLog.create([
    { userId, action: 'RENAME_PROJECT', requestId: 'r2', createdAt: new Date('2026-12-10T10:00:00Z') },
    { userId, action: 'DELETE_PROJECT', requestId: 'r3', createdAt: new Date('2026-12-14T10:00:00Z') }
  ]);
  return String(userId);
};

const get = (token: string, path: string) => request(app).get(`/api/admin/audit${path}`).set(auth(token));

describe('Consulta del registro de actividad', () => {
  it('solo los administradores pueden consultarlo', async () => {
    const { token } = await createTestUser('teacher', 'docente@test.com');
    for (const path of ['/requests', '/requests/x', '/events', '/actions', '/stats']) {
      expect((await get(token, path)).status).toBe(403);
    }
  });

  it('lista las peticiones sin entrada ni salida, ocultando las lecturas salvo que se pidan', async () => {
    const userId = await seed();
    const { token } = await createTestUser('admin', 'admin@test.com');

    const writes = await get(token, `/requests?userId=${userId}`);
    expect(writes.body).toMatchObject({ total: 2, page: 1, pageSize: AUDIT_PAGE_SIZE });
    expect(writes.body.items.map((i: any) => i.requestId)).toEqual(['r3', 'r2']);
    expect(writes.body.items[1].body).toBeUndefined();
    expect(writes.body.items[1].response).toBeUndefined();

    expect((await get(token, `/requests?userId=${userId}&includeReads=true`)).body.total).toBe(3);
    expect((await get(token, `/requests?userId=${userId}&method=get`)).body.items[0].requestId).toBe('r1');
    expect((await get(token, `/requests?userId=${userId}&route=projects/p2`)).body.items[0].requestId).toBe('r3');
    expect((await get(token, `/requests?userId=${userId}&from=2026-12-10&to=2026-12-10`)).body.items[0].requestId).toBe('r2');
    expect((await get(token, `/requests?requestId=r2`)).body.total).toBe(1);
    expect((await get(token, `/requests?userId=${userId}&page=2`)).body).toMatchObject({ page: 2, items: [] });
  });

  it('devuelve el detalle completo de una petición', async () => {
    await seed();
    const { token } = await createTestUser('admin', 'admin@test.com');
    const entry = await RequestLog.findOne({ requestId: 'r2' });
    const res = await get(token, `/requests/${entry!._id}`);
    expect(res.body).toMatchObject({ requestId: 'r2', body: { title: 'Huerto' }, response: { ok: true } });
    expect((await get(token, '/requests/no-es-un-id')).status).toBe(404);
    expect((await get(token, `/requests/${new mongoose.Types.ObjectId()}`)).status).toBe(404);
  });

  it('lista los eventos con filtros y las acciones que existen', async () => {
    const userId = await seed();
    const { token } = await createTestUser('admin', 'admin@test.com');
    const events = await get(token, `/events?userId=${userId}`);
    expect(events.body.items.map((e: any) => e.action)).toEqual(['DELETE_PROJECT', 'RENAME_PROJECT']);
    expect((await get(token, `/events?action=RENAME_PROJECT`)).body.items[0].requestId).toBe('r2');
    expect((await get(token, `/events?requestId=r3`)).body.total).toBe(1);
    expect((await get(token, '/actions')).body).toEqual(expect.arrayContaining(['DELETE_PROJECT', 'RENAME_PROJECT']));
  });

  it('informa del número de registros y del espacio que ocupan', async () => {
    await seed();
    const { token } = await createTestUser('admin', 'admin@test.com');
    const stats = (await get(token, '/stats')).body;
    expect(stats.requests).toBeGreaterThanOrEqual(3);
    expect(stats.events).toBeGreaterThanOrEqual(2);
    expect(stats.requestStorageBytes === null || stats.requestStorageBytes > 0).toBe(true);

    vi.spyOn(RequestLog, 'aggregate').mockImplementationOnce(() => { throw new Error('sin stats'); });
    expect((await get(token, '/stats')).body.requestStorageBytes).toBeNull();
  });

  it('responde 500 si falla la base de datos', async () => {
    const { token } = await createTestUser('admin', 'admin@test.com');
    const boom = () => { throw new Error('Mongo caído'); };
    vi.spyOn(RequestLog, 'find').mockImplementationOnce(boom);
    expect((await get(token, '/requests')).status).toBe(500);
    vi.spyOn(RequestLog, 'findById').mockImplementationOnce(boom);
    expect((await get(token, `/requests/${new mongoose.Types.ObjectId()}`)).status).toBe(500);
    vi.spyOn(ActivityLog, 'find').mockImplementationOnce(boom);
    expect((await get(token, '/events')).status).toBe(500);
    vi.spyOn(ActivityLog, 'distinct').mockImplementationOnce(boom);
    expect((await get(token, '/actions')).status).toBe(500);
    vi.spyOn(RequestLog, 'estimatedDocumentCount').mockImplementationOnce(boom);
    expect((await get(token, '/stats')).status).toBe(500);
  });

  it('construye los filtros ignorando valores no válidos', () => {
    expect(requestFilter({ userId: 'x', from: 'no-fecha', route: 'a.b' } as any)).toEqual({
      method: { $nin: ['GET', 'HEAD'] },
      $or: [{ route: { $regex: 'a\\.b', $options: 'i' } }, { path: { $regex: 'a\\.b', $options: 'i' } }]
    });
    const projectId = String(new mongoose.Types.ObjectId());
    expect(eventFilter({ projectId, action: ' LOGIN ' } as any)).toEqual({ projectId, action: 'LOGIN' });
    expect(eventFilter({ projectId: 'x', userId: 7 } as any)).toEqual({});
  });
});
