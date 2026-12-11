import { issueAccessLink, type AccessPurpose } from './access-link.service';
import { buildAccessMail, type MailLang } from './access-mail';
import { sendMail } from './mailer';

export interface AccessDelivery {
  link: string;
  mailSent: boolean;
}

interface Recipient {
  _id: unknown;
  name: string;
  email: string;
}

/**
 * Crea un enlace de acceso y lo envía por correo. Si el correo falla no se pierde el enlace:
 * se devuelve igualmente para que el administrador pueda copiarlo.
 */
export const deliverAccessLink = async (user: Recipient, purpose: AccessPurpose, lang: MailLang): Promise<AccessDelivery> => {
  const link = await issueAccessLink(user._id, purpose);
  try {
    const mailSent = await sendMail(buildAccessMail(purpose, lang, user, link));
    return { link, mailSent };
  } catch (err) {
    console.error(`[Mail] Fallo al enviar el correo (${purpose}):`, (err as Error).message);
    return { link, mailSent: false };
  }
};
