import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import { app } from '../server';
import { connectDB, closeDB, clearDB } from './testSetup';
import { createTestUser } from './testUtils';
import { User } from '../models/User';

beforeAll(async () => await connectDB());
afterAll(async () => await closeDB());
beforeEach(async () => await clearDB());

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const URL = '/api/users/me/last-view';

describe('GET /api/users/me/last-view', () => {
  it('un usuario sin pantalla guardada recibe null', async () => {
    const { token } = await createTestUser('teacher', 'nuevo@test.com');
    const res = await request(app).get(URL).set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ view: null, device: null, project: null, updatedAt: null });
  });

  it('descarta un valor guardado que ya no es una pantalla', async () => {
    const { token, user } = await createTestUser('teacher', 'raro@test.com');
    await User.collection.updateOne({ _id: user._id }, { $set: { lastView: 'antigua' } });
    expect((await request(app).get(URL).set(auth(token))).body.view).toBeNull();
  });

  it('responde 404 si el usuario del token ya no existe', async () => {
    const { token, user } = await createTestUser('teacher', 'borrado@test.com');
    await User.deleteOne({ _id: user._id });
    expect((await request(app).get(URL).set(auth(token))).status).toBe(404);
  });

  it('responde 500 si falla la base de datos', async () => {
    const { token } = await createTestUser('teacher', 'error@test.com');
    const spy = vi.spyOn(User, 'findById').mockImplementationOnce(() => { throw new Error('db'); });
    expect((await request(app).get(URL).set(auth(token))).status).toBe(500);
    spy.mockRestore();
  });

  it('exige sesión', async () => {
    expect((await request(app).get(URL)).status).toBe(401);
  });
});

describe('PUT /api/users/me/last-view', () => {
  it('guarda la pantalla y la devuelve en el siguiente acceso', async () => {
    const { token, user } = await createTestUser('pending', 'guardar@test.com');
    const res = await request(app).put(URL).set(auth(token)).send({ view: 'history', device: 'movil' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ view: 'history', device: 'movil' });
    expect(Date.parse(res.body.updatedAt)).toBeGreaterThan(Date.now() - 60_000);
    expect((await User.findById(user._id))?.lastView).toBe('history');
    expect((await request(app).get(URL).set(auth(token))).body).toEqual(res.body);
  });

  it('sin un identificador de navegador válido guarda la pantalla sin él', async () => {
    const { token } = await createTestUser('teacher', 'sindispositivo@test.com');
    await request(app).put(URL).set(auth(token)).send({ view: 'mapa', device: 'pc' });
    for (const device of [undefined, '', 'x'.repeat(65), 7]) {
      const res = await request(app).put(URL).set(auth(token)).send({ view: 'mapa', device });
      expect(res.body.device).toBeNull();
    }
  });

  it('guarda el proyecto abierto solo en el taller y si es un identificador válido', async () => {
    const { token } = await createTestUser('teacher', 'proyecto@test.com');
    const id = new mongoose.Types.ObjectId().toString();
    const put = (body: object) => request(app).put(URL).set(auth(token)).send(body);
    expect((await put({ view: 'taller', project: id })).body.project).toBe(id);
    expect((await request(app).get(URL).set(auth(token))).body).toMatchObject({ view: 'taller', project: id });
    expect((await put({ view: 'taller', project: 'no-es-un-id' })).body.project).toBeNull();
    expect((await put({ view: 'history', project: id })).body.project).toBeNull();
  });

  it('no devuelve un proyecto guardado fuera del taller', async () => {
    const { token, user } = await createTestUser('teacher', 'fuera@test.com');
    const id = new mongoose.Types.ObjectId().toString();
    await User.collection.updateOne({ _id: user._id }, { $set: { lastView: 'mapa', lastViewProject: id } });
    expect((await request(app).get(URL).set(auth(token))).body.project).toBeNull();
  });

  it('rechaza pantallas desconocidas o de un solo uso', async () => {
    const { token } = await createTestUser('teacher', 'invalida@test.com');
    for (const view of ['nada', 'oauth-consent', 42, undefined]) {
      expect((await request(app).put(URL).set(auth(token)).send({ view })).status).toBe(400);
    }
  });

  it('solo un administrador guarda la administración', async () => {
    const teacher = await createTestUser('teacher', 'docente@test.com');
    expect((await request(app).put(URL).set(auth(teacher.token)).send({ view: 'admin' })).status).toBe(400);
    const admin = await createTestUser('admin', 'admin@test.com');
    expect((await request(app).put(URL).set(auth(admin.token)).send({ view: 'admin' })).status).toBe(200);
  });

  it('responde 404 si el usuario del token ya no existe', async () => {
    const { token, user } = await createTestUser('teacher', 'borrado@test.com');
    await User.deleteOne({ _id: user._id });
    expect((await request(app).put(URL).set(auth(token)).send({ view: 'home' })).status).toBe(404);
  });

  it('responde 500 si falla la base de datos', async () => {
    const { token } = await createTestUser('teacher', 'error@test.com');
    const spy = vi.spyOn(User, 'findByIdAndUpdate').mockImplementationOnce(() => { throw new Error('db'); });
    expect((await request(app).put(URL).set(auth(token)).send({ view: 'home' })).status).toBe(500);
    spy.mockRestore();
  });
});
