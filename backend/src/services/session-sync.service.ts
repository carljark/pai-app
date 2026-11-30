import { markSessionChanged } from '../middlewares/session-token';
import { sendToUser } from './sse.service';

/** Evento SSE que pide al frontend renovar la sesión para recoger los permisos nuevos. */
export const SESSION_CHANGED_EVENT = 'SESSION_CHANGED';

/**
 * Tras cambiar los permisos de un usuario (o borrarlo): sus tokens actuales se renuevan en la
 * próxima petición y, si tiene la aplicación abierta, se le avisa por SSE para que la haga ya.
 * Si el usuario se ha borrado, esa petición responde 401 y su sesión se cierra.
 */
export const notifySessionChanged = (userId: string): void => {
  markSessionChanged(userId);
  sendToUser(userId, { type: SESSION_CHANGED_EVENT });
};
