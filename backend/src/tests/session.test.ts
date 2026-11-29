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
  needsRefresh,
  signSessionToken
} from '../middlewares/session-token';

beforeAll(async () => await connectDB());
afterAll(async () => await closeDB());
beforeEach(async () => await clearDB());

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
  it('needsRefresh solo renueva tokens con más de un día de antigüedad', () => {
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
});
