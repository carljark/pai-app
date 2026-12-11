import { describe, it, expect, vi, afterEach } from 'vitest';

const { sendMailMock, createTransportMock } = vi.hoisted(() => {
  const sendMailMock = vi.fn();
  return { sendMailMock, createTransportMock: vi.fn((_options: unknown) => ({ sendMail: sendMailMock })) };
});
vi.mock('nodemailer', () => ({ default: { createTransport: createTransportMock } }));

import { sendMail, isMailConfigured } from '../services/mailer';
import { AttemptLimiter } from '../services/attempt-limiter';
import { buildAccessMail, mailLang } from '../services/access-mail';

const MESSAGE = { to: 'ana@x.es', subject: 'Asunto', text: 'Texto' };
const SMTP_KEYS = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'SMTP_PASS', 'MAIL_FROM', 'NODE_ENV'];
const savedEnv = Object.fromEntries(SMTP_KEYS.map(k => [k, process.env[k]]));

afterEach(() => {
  for (const k of SMTP_KEYS) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe('mailer', () => {
  it('sin SMTP_HOST no envía: en desarrollo escribe el correo en el log y en producción solo avisa', async () => {
    delete process.env.SMTP_HOST;
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    process.env.NODE_ENV = 'development';
    expect(isMailConfigured()).toBe(false);
    expect(await sendMail(MESSAGE)).toBe(false);
    expect(log.mock.calls[0]![0]).toContain('Texto');
    process.env.NODE_ENV = 'production';
    expect(await sendMail(MESSAGE)).toBe(false);
    expect(warn.mock.calls[0]![0]).not.toContain('Texto');
    expect(createTransportMock).not.toHaveBeenCalled();
  });

  it('con SMTP envía con las variables del entorno y el remitente MAIL_FROM', async () => {
    Object.assign(process.env, { SMTP_HOST: 'smtp.x', SMTP_PORT: '465', SMTP_SECURE: 'true', SMTP_USER: 'u', SMTP_PASS: 'p', MAIL_FROM: 'Plappin <u@x>' });
    expect(await sendMail(MESSAGE)).toBe(true);
    expect(createTransportMock).toHaveBeenCalledWith({ host: 'smtp.x', port: 465, secure: true, auth: { user: 'u', pass: 'p' } });
    expect(sendMailMock).toHaveBeenCalledWith({ from: 'Plappin <u@x>', ...MESSAGE });
  });

  it('sin usuario SMTP no autentica y usa el puerto 587 por defecto', async () => {
    process.env.SMTP_HOST = 'smtp.x';
    for (const k of ['SMTP_PORT', 'SMTP_SECURE', 'SMTP_USER', 'MAIL_FROM']) delete process.env[k];
    await sendMail(MESSAGE);
    expect(createTransportMock).toHaveBeenCalledWith({ host: 'smtp.x', port: 587, secure: false });
    expect(sendMailMock).toHaveBeenCalledWith({ from: undefined, ...MESSAGE });
  });
});

describe('AttemptLimiter', () => {
  it('permite hasta el máximo por clave y ventana, y vuelve a permitir al acabar la ventana', () => {
    const limiter = new AttemptLimiter(2, 1000);
    expect(limiter.allow('a', 0)).toBe(true);
    expect(limiter.allow('a', 10)).toBe(true);
    expect(limiter.allow('a', 20)).toBe(false);
    expect(limiter.allow('b', 20)).toBe(true);
    expect(limiter.allow('a', 1000)).toBe(true);
  });
});

describe('access-mail', () => {
  it('mailLang solo acepta ca; lo demás es castellano', () => {
    expect(mailLang('ca')).toBe('ca');
    expect(mailLang('fr')).toBe('es');
    expect(mailLang(undefined)).toBe('es');
  });

  it('los correos llevan el nombre y el enlace en el idioma pedido', () => {
    const to = { name: 'Ana', email: 'ana@x.es' };
    const invite = buildAccessMail('invite', 'es', to, 'https://p/?invitacion=t');
    expect(invite).toMatchObject({ to: 'ana@x.es', subject: 'Invitación a Plappin' });
    expect(invite.text).toContain('Hola, Ana');
    expect(invite.text).toContain('https://p/?invitacion=t');
    expect(buildAccessMail('invite', 'ca', to, 'L').subject).toBe('Invitació a Plappin');
    expect(buildAccessMail('reset', 'es', to, 'L').text).toContain('1 hora');
    expect(buildAccessMail('reset', 'ca', to, 'L').subject).toBe('Recuperar la contrasenya de Plappin');
  });
});
