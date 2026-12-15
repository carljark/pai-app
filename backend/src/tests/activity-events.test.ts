import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import request from 'supertest';

const { sendMailMock } = vi.hoisted(() => ({ sendMailMock: vi.fn() }));
vi.mock('../services/mailer', () => ({ sendMail: sendMailMock, isMailConfigured: () => true }));

import { app } from '../server';
import { connectDB, closeDB, clearDB } from './testSetup';
import { createTestUser, waitForRequestLog } from './testUtils';
import { ActivityLog } from '../models/ActivityLog';
import { RequestLog } from '../models/RequestLog';
import { User } from '../models/User';
import { OAuthRequest } from '../models/OAuthRequest';
import { OAuthGrant } from '../models/OAuthGrant';
import { Solicitud } from '../models/Solicitud';
import { issueAccessLink } from '../services/access-link.service';
import { logActivity } from '../services/activity-log.service';

beforeAll(async () => await connectDB());
afterAll(async () => await closeDB());
beforeEach(async () => {
  await clearDB();
  sendMailMock.mockReset().mockResolvedValue(true);
});
afterEach(() => vi.restoreAllMocks());

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const event = (action: string) => ActivityLog.findOne({ action }).lean<any>();
const requestIdOf = (res: request.Response) => res.headers['x-request-id'];

describe('Eventos de autenticación', () => {
  it('registro e inicio de sesión correcto, enlazados con su petición', async () => {
    await request(app).post('/api/auth/register').send({ name: 'Ana', email: 'ana@test.com', password: 'secreta123' });
    const login = await request(app).post('/api/auth/login').send({ email: 'ana@test.com', password: 'secreta123' });
    const user = await User.findOne({ email: 'ana@test.com' });

    expect(String((await event('REGISTER'))?.userId)).toBe(String(user!._id));
    const loginEvent = await event('LOGIN');
    expect(String(loginEvent.userId)).toBe(String(user!._id));
    expect(loginEvent.requestId).toBe(requestIdOf(login));
    const log = await waitForRequestLog({ requestId: requestIdOf(login) });
    expect(String(log.userId)).toBe(String(user!._id));
  });

  it('inicio de sesión fallido con el correo intentado y el motivo', async () => {
    await createTestUser('teacher', 'existe@test.com');
    await request(app).post('/api/auth/login').send({ email: 'nadie@test.com', password: 'x' });
    await request(app).post('/api/auth/login').send({ email: 'existe@test.com', password: 'mala' });
    const failed = await ActivityLog.find({ action: 'LOGIN_FAILED' }).sort({ createdAt: 1 }).lean<any[]>();
    expect(failed.map((f) => f.details)).toEqual([
      { email: 'nadie@test.com', reason: 'usuario inexistente' },
      { email: 'existe@test.com', reason: 'contraseña incorrecta' }
    ]);
    expect(failed[0].userId).toBeUndefined();
  });

  it('recuperación de contraseña: solicitud y cambio', async () => {
    const { user } = await createTestUser('teacher', 'olvido@test.com');
    await request(app).post('/api/auth/forgot-password').send({ email: 'olvido@test.com' });
    expect(await event('PASSWORD_RESET_REQUESTED')).toMatchObject({ details: { mailSent: true } });

    const token = new URL(await issueAccessLink(user._id, 'reset')).searchParams.get('restablecer');
    const res = await request(app).post('/api/auth/reset-password').send({ token, password: 'nueva12345' });
    expect(res.status).toBe(200);
    expect(String((await event('PASSWORD_RESET'))?.userId)).toBe(String(user._id));
    const log = await waitForRequestLog({ requestId: requestIdOf(res) });
    expect(log.body).toEqual({ token: '[OCULTO]', password: '[OCULTO]' });
    expect(String(log.userId)).toBe(String(user._id));
  });
});

describe('Eventos de administración', () => {
  it('invitar, reenviar, aceptar la invitación y cambiar permisos', async () => {
    const admin = await createTestUser('admin', 'admin@test.com');
    const invited = await request(app).post('/api/admin/users/invite').set(auth(admin.token)).send({ name: 'Bea', email: 'bea@test.com' });
    const id = invited.body.user._id;
    expect(await event('ADMIN_INVITE_USER')).toMatchObject({ details: { targetUserId: id, targetEmail: 'bea@test.com', mailSent: true } });

    const resent = await request(app).post(`/api/admin/users/${id}/invite`).set(auth(admin.token)).send({});
    expect(await event('ADMIN_RESEND_INVITATION')).toMatchObject({ details: { targetUserId: id } });
    const inviteLog = await waitForRequestLog({ requestId: requestIdOf(resent) });
    expect(inviteLog.response.link).toBe('[OCULTO]');

    const token = new URL(resent.body.link).searchParams.get('invitacion');
    await request(app).post('/api/auth/accept-invitation').send({ token, password: 'secreta123' });
    expect(String((await event('ACCEPT_INVITATION'))?.userId)).toBe(id);

    await request(app).put(`/api/admin/users/${id}/role`).set(auth(admin.token)).send({ role: 'admin' });
    const update = await event('ADMIN_UPDATE_USER');
    expect(String(update.userId)).toBe(String(admin.user._id));
    expect(update.details).toEqual({ targetUserId: id, targetEmail: 'bea@test.com', changes: { role: 'admin' } });
  });

  it('eliminar una cuenta anonimiza sus registros y lo deja anotado', async () => {
    const admin = await createTestUser('admin', 'admin@test.com');
    const teacher = await createTestUser('teacher', 'borrar@test.com');
    await request(app).get('/api/projects').set(auth(teacher.token)).set('User-Agent', 'Su navegador');
    await request(app).post('/api/auth/login').send({ email: 'borrar@test.com', password: 'mala' });
    await waitForRequestLog({ userId: teacher.user._id, path: '/api/projects' });
    await waitForRequestLog({ path: '/api/auth/login' });

    const res = await request(app).delete(`/api/admin/users/${teacher.user._id}`).set(auth(admin.token));
    expect(res.status).toBe(200);
    const own = await RequestLog.findOne({ userId: teacher.user._id, path: '/api/projects' }).lean<any>();
    expect(own).toMatchObject({ anonymized: true, method: 'GET', status: 200 });
    for (const field of ['userEmail', 'ip', 'userAgent', 'query', 'body', 'response']) expect(own[field]).toBeUndefined();
    const failedLogin = await RequestLog.findOne({ path: '/api/auth/login' }).lean<any>();
    expect(failedLogin.anonymized).toBe(true);
    expect(failedLogin.body).toBeUndefined();
    expect((await event('LOGIN_FAILED'))?.details).toEqual({ reason: 'contraseña incorrecta' });
    const deletion = await event('ADMIN_DELETE_USER');
    expect(String(deletion.userId)).toBe(String(admin.user._id));
    expect(deletion.details).toEqual({ targetUserId: String(teacher.user._id) });
  });

  it('ajustes del centro y solicitudes', async () => {
    const admin = await createTestUser('admin', 'admin@test.com');
    await request(app).put('/api/settings').set(auth(admin.token)).send({ schoolName: 'IES Sa Serra', schoolCity: 'Maó', schoolContext: 'x' });
    expect(await event('UPDATE_SETTINGS')).toMatchObject({ details: { schoolName: 'IES Sa Serra', schoolCity: 'Maó' } });

    const teacher = await createTestUser('teacher', 'docente@test.com');
    const created = await request(app).post('/api/solicitudes').set(auth(teacher.token)).send({
      centro: { nombre: 'IES Joan Ramis i Ramis', municipio: 'Maó', web: 'https://iesjoanramis.org' }, ciclos: ['SSC33'], idioma: 'es'
    });
    expect(created.status).toBe(201);
    const solicitud = await Solicitud.findOne();
    expect(await event('CREATE_SOLICITUD')).toMatchObject({ details: { solicitudId: String(solicitud!._id) } });

    await request(app).patch(`/api/admin/solicitudes/${solicitud!._id}`).set(auth(admin.token)).send({ adminNotes: 'Revisado' });
    expect(await event('UPDATE_SOLICITUD')).toMatchObject({ details: { solicitudId: String(solicitud!._id), campos: ['adminNotes'] } });
  });
});

describe('Eventos de conexiones con asistentes de IA', () => {
  it('crear y revocar un token personal', async () => {
    const { token } = await createTestUser('teacher', 'tokens@test.com');
    const created = await request(app).post('/api/users/me/tokens').set(auth(token)).send({ name: 'Claude Code' });
    expect(await event('CREATE_API_TOKEN')).toMatchObject({ details: { tokenId: created.body._id, tokenName: 'Claude Code' } });
    expect(JSON.stringify(await event('CREATE_API_TOKEN'))).not.toContain(created.body.token);
    await request(app).delete(`/api/users/me/tokens/${created.body._id}`).set(auth(token));
    expect(await event('REVOKE_API_TOKEN')).toMatchObject({ details: { tokenId: created.body._id } });
  });

  it('aceptar, rechazar y revocar una autorización OAuth', async () => {
    const { token, user } = await createTestUser('teacher', 'oauth@test.com');
    const base = { clientId: 'cliente-1', redirectUri: 'https://claude.ai/api/mcp/auth_callback', codeChallenge: 'x', expiresAt: new Date(Date.now() + 60_000) };
    await OAuthRequest.create({ ...base, requestId: 'r-no' });
    await OAuthRequest.create({ ...base, requestId: 'r-si' });

    await request(app).post('/api/oauth/requests/r-no').set(auth(token)).send({ approve: false });
    expect(await event('OAUTH_DENY')).toMatchObject({ details: { clientId: 'cliente-1' } });
    const approved = await request(app).post('/api/oauth/requests/r-si').set(auth(token)).send({ approve: true });
    expect(await event('OAUTH_APPROVE')).toMatchObject({ details: { clientId: 'cliente-1' } });
    const log = await waitForRequestLog({ requestId: requestIdOf(approved) });
    expect(log.response.redirectUrl).toContain('code=[OCULTO]');

    const grant = await OAuthGrant.findOne({ userId: user._id });
    await request(app).delete(`/api/oauth/grants/${grant!._id}`).set(auth(token));
    expect(await event('OAUTH_REVOKE')).toMatchObject({ details: { grantId: String(grant!._id) } });
  });
});

describe('logActivity', () => {
  it('nunca lanza: si falla, solo lo escribe en consola', async () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(ActivityLog, 'create').mockRejectedValueOnce(new Error('Mongo caído') as never);
    await expect(logActivity({}, 'PRUEBA')).resolves.toBeUndefined();
    expect(errors).toHaveBeenCalledWith(expect.stringContaining('PRUEBA'), 'Mongo caído');
  });
});
