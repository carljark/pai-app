import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { app } from '../server';
import { connectDB, closeDB, clearDB } from './testSetup';
import { User } from '../models/User';
import {
  JWT_SECRET,
  REFRESHED_TOKEN_HEADER,
  SESSION_REFRESH_AFTER_SECONDS,
  clearSessionChanges,
  markSessionChanged,
  needsRefresh,
  signSessionToken
} from '../middlewares/session-token';
import * as sse from '../services/sse.service';

beforeAll(async () => await connectDB());
afterAll(async () => await closeDB());
beforeEach(async () => {
  await clearDB();
  clearSessionChanges();
});

const HEADER = REFRESHED_TOKEN_HEADER.toLowerCase();
const URL = '/api/notifications';

const createUser = () =>
  User.create({ name: 'Ana', email: 'ana@test.com', password: 'x', role: 'teacher', canUseAi: true });

/** Token firmado como si se hubiera emitido hace `ageSeconds` segundos. */
const agedToken = (payload: object, ageSeconds: number, expiresInSeconds = 7 * 24 * 3600) => {
  const iat = Math.floor(Date.now() / 1000) - ageSeconds;
  return jwt.sign({ ...payload, iat, exp: iat + expiresInSeconds }, JWT_SECRET);
};

const get = (token: string) => request(app).get(URL).set('Authorization', `Bearer ${token}`);

describe('Sesión deslizante', () => {
  it('needsRefresh solo renueva tokens con más de 15 minutos de antigüedad', () => {
    expect(SESSION_REFRESH_AFTER_SECONDS).toBe(15 * 60);
    const now = Date.now();
    expect(needsRefresh({}, now)).toBe(false);
    expect(needsRefresh({ iat: now / 1000 - 60 }, now)).toBe(false);
    expect(needsRefresh({ iat: now / 1000 - SESSION_REFRESH_AFTER_SECONDS - 1 }, now)).toBe(true);
  });

  it('el login emite un token de sesión de 7 días', async () => {
    const user = await createUser();
    const decoded = jwt.decode(signSessionToken(user)) as jwt.JwtPayload;
    expect(decoded.exp! - decoded.iat!).toBe(7 * 24 * 3600);
    expect(decoded.email).toBe('ana@test.com');
  });

  it('un token reciente no se renueva', async () => {
    const user = await createUser();
    const res = await get(signSessionToken(user));
    expect(res.status).toBe(200);
    expect(res.headers[HEADER]).toBeUndefined();
  });

  it('un token de más de un día se renueva con los datos actuales del usuario', async () => {
    const user = await createUser();
    const old = agedToken({ _id: user._id, role: 'pending', name: 'Ana', email: 'ana@test.com' }, 2 * 24 * 3600);
    const res = await get(old);
    expect(res.status).toBe(200);
    const refreshed = jwt.verify(res.headers[HEADER] as string, JWT_SECRET) as jwt.JwtPayload;
    expect(refreshed.role).toBe('teacher');
    expect(refreshed.exp! * 1000).toBeGreaterThan(Date.now() + 6 * 24 * 3600 * 1000);
  });

  it('expone la cabecera del token renovado en CORS', async () => {
    const user = await createUser();
    const res = await get(signSessionToken(user)).set('Origin', 'http://otro.test');
    expect(res.headers['access-control-expose-headers']).toContain(REFRESHED_TOKEN_HEADER);
  });

  it('un token caducado devuelve 401', async () => {
    const user = await createUser();
    const expired = agedToken({ _id: user._id, role: 'teacher' }, 8 * 24 * 3600);
    const res = await get(expired);
    expect(res.status).toBe(401);
    expect(res.body.code).toBeUndefined();
  });

  it('si el usuario ya no existe, devuelve 401 al renovar', async () => {
    const user = await createUser();
    const old = agedToken({ _id: user._id, role: 'teacher' }, 2 * 24 * 3600);
    await User.deleteOne({ _id: user._id });
    const res = await get(old);
    expect(res.status).toBe(401);
  });

  it('si Mongo falla al renovar, sigue con el token actual', async () => {
    const user = await createUser();
    const old = agedToken({ _id: user._id, role: 'teacher' }, 2 * 24 * 3600);
    const spy = vi.spyOn(User, 'findById').mockImplementationOnce(() => {
      throw new Error('DB');
    });
    const res = await get(old);
    spy.mockRestore();
    expect(res.status).toBe(200);
    expect(res.headers[HEADER]).toBeUndefined();
  });

  it('needsRefresh renueva los tokens emitidos hasta un cambio de permisos, y no los posteriores', () => {
    const now = 1_000_000_000;
    const iat = now / 1000 - 60;
    expect(needsRefresh({ iat, _id: 'u1' }, now)).toBe(false);
    markSessionChanged('u1', now);
    expect(needsRefresh({ iat, _id: 'u1' }, now)).toBe(true);
    expect(needsRefresh({ iat: now / 1000, _id: 'u1' }, now)).toBe(true); // mismo segundo
    expect(needsRefresh({ iat: now / 1000 + 1, _id: 'u1' }, now + 1000)).toBe(false);
    expect(needsRefresh({ iat, _id: 'u2' }, now)).toBe(false);
  });

  it('markSessionChanged olvida los cambios que ya cubre el umbral de antigüedad', () => {
    const now = 1_000_000_000;
    markSessionChanged('viejo', now);
    const later = now + (SESSION_REFRESH_AFTER_SECONDS + 1) * 1000;
    markSessionChanged('nuevo', later);
    // Olvidar el cambio no altera nada: un token anterior a él ya se renueva por antigüedad
    expect(needsRefresh({ iat: now / 1000 - 5, _id: 'viejo' }, later)).toBe(true);
    expect(needsRefresh({ iat: later / 1000 - 5, _id: 'viejo' }, later)).toBe(false);
  });

  it('al cambiar permisos avisa por SSE y renueva al momento el token del usuario', async () => {
    const admin = await User.create({ name: 'Admin', email: 'admin@test.com', password: 'x', role: 'admin' });
    const user = await createUser();
    const userToken = signSessionToken(user);
    const sendSpy = vi.spyOn(sse, 'sendToUser');

    const update = await request(app)
      .put(`/api/admin/users/${user._id}/role`)
      .set('Authorization', `Bearer ${signSessionToken(admin)}`)
      .send({ role: 'admin', canUseAi: false });
    expect(update.status).toBe(200);
    expect(sendSpy).toHaveBeenCalledWith(user._id.toString(), { type: 'SESSION_CHANGED' });
    sendSpy.mockRestore();

    const res = await request(app).get('/api/users/me/session').set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ role: 'admin', canUseAi: false });
    const refreshed = jwt.verify(res.headers[HEADER] as string, JWT_SECRET) as jwt.JwtPayload;
    expect(refreshed).toMatchObject({ role: 'admin', canUseAi: false });
  });

  it('al borrar un usuario, su siguiente petición cierra la sesión', async () => {
    const admin = await User.create({ name: 'Admin', email: 'admin@test.com', password: 'x', role: 'admin' });
    const user = await createUser();
    const userToken = signSessionToken(user);
    const del = await request(app)
      .delete(`/api/admin/users/${user._id}`)
      .set('Authorization', `Bearer ${signSessionToken(admin)}`);
    expect(del.status).toBe(200);
    const res = await request(app).get('/api/users/me/session').set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('ACCOUNT_DELETED');
  });

  it('GET /api/users/me/session responde sin renovar un token reciente', async () => {
    const user = await createUser();
    const res = await request(app).get('/api/users/me/session').set('Authorization', `Bearer ${signSessionToken(user)}`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ role: 'teacher', canUseAi: true });
    expect(res.headers[HEADER]).toBeUndefined();
  });
});
