import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';

const { sendMailMock } = vi.hoisted(() => ({ sendMailMock: vi.fn() }));
vi.mock('../services/mailer', () => ({ sendMail: sendMailMock, isMailConfigured: () => true }));

import { app } from '../server';
import { connectDB, closeDB, clearDB } from './testSetup';
import { createTestUser } from './testUtils';
import { User } from '../models/User';
import { issueAccessLink } from '../services/access-link.service';

beforeAll(async () => await connectDB());
afterAll(async () => await closeDB());
beforeEach(async () => {
  await clearDB();
  sendMailMock.mockReset().mockResolvedValue(true);
});

const tokenOf = (link: string, param: string) => new URL(link).searchParams.get(param)!;

/** Invita como administrador; el administrador se crea una sola vez por test. */
let adminToken: string | null = null;
beforeEach(() => { adminToken = null; });

const invite = async (body: object) => {
  adminToken ??= (await createTestUser('admin', 'admin@plappin.org')).token;
  return request(app).post('/api/admin/users/invite').set('Authorization', `Bearer ${adminToken}`).send(body);
};

describe('Invitaciones', () => {
  it('el administrador invita: crea un docente pendiente de invitación, envía el correo y devuelve el enlace', async () => {
    const res = await invite({ name: ' Ana ', email: ' ANA@x.es ', lang: 'ca' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ mailSent: true, user: { name: 'Ana', email: 'ana@x.es', role: 'teacher', invitePending: true } });
    expect(res.body.link).toMatch(/\?invitacion=[0-9a-f]{64}$/);
    expect(sendMailMock.mock.calls[0]![0]).toMatchObject({ to: 'ana@x.es', subject: 'Invitació a Plappin' });
    const stored = await User.findOne({ email: 'ana@x.es' }).select('+accessTokenHash');
    expect(stored!.accessTokenHash).not.toBe(tokenOf(res.body.link, 'invitacion'));
  });

  it('rechaza datos incompletos, correos registrados y a quien no es administrador', async () => {
    expect((await invite({ name: '', email: 'a@x.es' })).status).toBe(400);
    expect((await invite({ name: 'A', email: 'no-es-correo' })).status).toBe(400);
    expect((await invite({ name: 'Admin', email: 'admin@plappin.org' })).status).toBe(409);
    const { token } = await createTestUser('teacher', 'profe@x.es');
    const res = await request(app).post('/api/admin/users/invite').set('Authorization', `Bearer ${token}`).send({ name: 'A', email: 'b@x.es' });
    expect(res.status).toBe(403);
    expect(sendMailMock).not.toHaveBeenCalled();
  });

  it('si el correo falla, la invitación se crea igualmente y devuelve el enlace para copiarlo', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    sendMailMock.mockRejectedValue(new Error('SMTP caído'));
    const res = await invite({ name: 'Ana', email: 'ana@x.es' });
    expect(res.status).toBe(201);
    expect(res.body.mailSent).toBe(false);
    expect(res.body.link).toContain('invitacion=');
  });

  it('aceptar la invitación fija la contraseña, inicia la sesión y el enlace deja de valer', async () => {
    const { body } = await invite({ name: 'Ana', email: 'ana@x.es' });
    const token = tokenOf(body.link, 'invitacion');
    expect((await request(app).post('/api/auth/accept-invitation').send({ token, password: 'corta' })).status).toBe(400);
    const res = await request(app).post('/api/auth/accept-invitation').send({ token, password: 'secreta123' });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeDefined();
    expect(res.body.user).toMatchObject({ email: 'ana@x.es', role: 'teacher' });
    expect((await User.findOne({ email: 'ana@x.es' }))!.invitePending).toBe(false);
    expect((await request(app).post('/api/auth/login').send({ email: 'ana@x.es', password: 'secreta123' })).status).toBe(200);
    const again = await request(app).post('/api/auth/accept-invitation').send({ token, password: 'otra12345' });
    expect(again.status).toBe(400);
    expect(again.body.error).toBe('El enlace no es válido o ha caducado');
  });

  it('reenviar genera un enlace nuevo, invalida el anterior y no vale para invitaciones ya aceptadas', async () => {
    const { body } = await invite({ name: 'Ana', email: 'ana@x.es' });
    const { token: adminToken } = await createTestUser('admin', 'admin2@plappin.org');
    const resend = () => request(app).post(`/api/admin/users/${body.user._id}/invite`).set('Authorization', `Bearer ${adminToken}`).send({});
    const res = await resend();
    expect(res.status).toBe(200);
    expect(res.body.link).not.toBe(body.link);
    const old = await request(app).post('/api/auth/accept-invitation').send({ token: tokenOf(body.link, 'invitacion'), password: 'secreta123' });
    expect(old.status).toBe(400);
    await request(app).post('/api/auth/accept-invitation').send({ token: tokenOf(res.body.link, 'invitacion'), password: 'secreta123' });
    expect((await resend()).status).toBe(409);
    const missing = await request(app).post('/api/admin/users/64b000000000000000000000/invite').set('Authorization', `Bearer ${adminToken}`);
    expect(missing.status).toBe(404);
  });

  it('un enlace caducado o de otro tipo no vale', async () => {
    const { user } = await createTestUser('teacher', 'ana@x.es');
    const expired = await issueAccessLink(user._id, 'invite', Date.now() - 8 * 24 * 60 * 60 * 1000);
    const res = await request(app).post('/api/auth/accept-invitation').send({ token: tokenOf(expired, 'invitacion'), password: 'secreta123' });
    expect(res.status).toBe(400);
    const reset = await issueAccessLink(user._id, 'reset');
    const wrong = await request(app).post('/api/auth/accept-invitation').send({ token: tokenOf(reset, 'restablecer'), password: 'secreta123' });
    expect(wrong.status).toBe(400);
    expect((await request(app).post('/api/auth/reset-password').send({ password: 'secreta123' })).status).toBe(400);
  });
});

describe('Recuperación de contraseña', () => {
  it('responde lo mismo exista o no la cuenta y solo envía correo si existe', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    await createTestUser('teacher', 'ana@x.es');
    const known = await request(app).post('/api/auth/forgot-password').send({ email: 'Ana@x.es', lang: 'es' });
    const unknown = await request(app).post('/api/auth/forgot-password').send({ email: 'nadie@x.es' });
    expect(known.status).toBe(200);
    expect(unknown.body).toEqual(known.body);
    expect(sendMailMock).toHaveBeenCalledTimes(1);
    expect(sendMailMock.mock.calls[0]![0].subject).toBe('Recuperar la contraseña de Plappin');
  });

  it('restablecer con el enlace cambia la contraseña e inicia la sesión', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    await createTestUser('teacher', 'ana@x.es');
    await request(app).post('/api/auth/forgot-password').send({ email: 'ana@x.es' });
    const link = sendMailMock.mock.calls[0]![0].text.match(/https?:\S+/)![0];
    const res = await request(app).post('/api/auth/reset-password').send({ token: tokenOf(link, 'restablecer'), password: 'nueva12345' });
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe('ana@x.es');
    expect((await request(app).post('/api/auth/login').send({ email: 'ana@x.es', password: 'nueva12345' })).status).toBe(200);
  });

  it('frena las peticiones repetidas con 429', async () => {
    const statuses = [];
    for (let i = 0; i < 6; i++) {
      statuses.push((await request(app).post('/api/auth/forgot-password').send({ email: 'spam@x.es' })).status);
    }
    expect(statuses).toContain(429);
  });
});
