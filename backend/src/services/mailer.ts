import nodemailer from 'nodemailer';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
}

/** `true` si hay un servidor SMTP configurado (`SMTP_HOST`). */
export const isMailConfigured = (): boolean => Boolean(process.env.SMTP_HOST);

const createTransport = () => {
  const user = process.env.SMTP_USER;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    ...(user ? { auth: { user, pass: process.env.SMTP_PASS } } : {})
  });
};

/**
 * Envía un correo por SMTP (variables `SMTP_*` y `MAIL_FROM`, ver
 * documentation/acceso_invitaciones_y_recuperacion.md). Sin `SMTP_HOST` no se envía: en
 * desarrollo el correo se escribe en el log y en producción solo se avisa. Devuelve si se envió.
 */
export const sendMail = async (message: MailMessage): Promise<boolean> => {
  if (!isMailConfigured()) {
    if (process.env.NODE_ENV === 'production') console.warn('[Mail] No enviado: falta SMTP_HOST.');
    else console.log(`[Mail] (sin SMTP) ${message.subject}\n${message.text}`);
    return false;
  }
  await createTransport().sendMail({ from: process.env.MAIL_FROM || process.env.SMTP_USER, ...message });
  return true;
};
