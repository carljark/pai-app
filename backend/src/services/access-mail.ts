import type { MailMessage } from './mailer';
import type { AccessPurpose } from './access-link.service';

/** Idioma del correo: el de la interfaz desde la que se pide (por defecto, castellano). */
export type MailLang = 'es' | 'ca';

export const mailLang = (value: unknown): MailLang => (value === 'ca' ? 'ca' : 'es');

type MailTexts = (name: string, link: string) => { subject: string; text: string };

const TEXTS: Record<AccessPurpose, Record<MailLang, MailTexts>> = {
  invite: {
    es: (name, link) => ({
      subject: 'Invitación a Plappin',
      text: `Hola, ${name}:\n\nTe han invitado a Plappin, la aplicación para diseñar proyectos intermodulares y situaciones de aprendizaje.\n\nPulsa este enlace para elegir tu contraseña y entrar:\n${link}\n\nEl enlace sirve una sola vez y caduca en 7 días.`
    }),
    ca: (name, link) => ({
      subject: 'Invitació a Plappin',
      text: `Hola, ${name}:\n\nT'han convidat a Plappin, l'aplicació per dissenyar projectes intermodulars i situacions d'aprenentatge.\n\nPitja aquest enllaç per triar la teva contrasenya i entrar:\n${link}\n\nL'enllaç serveix una sola vegada i caduca d'aquí a 7 dies.`
    })
  },
  reset: {
    es: (name, link) => ({
      subject: 'Recuperar la contraseña de Plappin',
      text: `Hola, ${name}:\n\nPulsa este enlace para elegir una contraseña nueva y entrar en Plappin:\n${link}\n\nEl enlace sirve una sola vez y caduca en 1 hora. Si no lo has pedido tú, ignora este correo.`
    }),
    ca: (name, link) => ({
      subject: 'Recuperar la contrasenya de Plappin',
      text: `Hola, ${name}:\n\nPitja aquest enllaç per triar una contrasenya nova i entrar a Plappin:\n${link}\n\nL'enllaç serveix una sola vegada i caduca d'aquí a 1 hora. Si no l'has demanat tu, ignora aquest correu.`
    })
  }
};

export const buildAccessMail = (
  purpose: AccessPurpose, lang: MailLang, to: { name: string; email: string }, link: string
): MailMessage => ({ to: to.email, ...TEXTS[purpose][lang](to.name, link) });
