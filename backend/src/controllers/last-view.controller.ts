import type { Response } from 'express';
import { User } from '../models/User';
import { isLastView } from '../data/app-views';

/** Última pantalla del usuario, para abrirla en su siguiente acceso desde cualquier dispositivo. */

/** GET /api/users/me/last-view → `{ view: string | null }` */
export const getLastView = async (req: any, res: Response) => {
  try {
    const user = await User.findById(req.user?._id).select('lastView');
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });
    res.json({ view: isLastView(user.lastView) ? user.lastView : null });
  } catch {
    res.status(500).json({ error: 'Error al cargar la última pantalla' });
  }
};

/** PUT /api/users/me/last-view — `{ view }`. La administración solo la guarda un administrador. */
export const updateLastView = async (req: any, res: Response) => {
  const view = req.body?.view;
  if (!isLastView(view) || (view === 'admin' && req.user?.role !== 'admin')) {
    return res.status(400).json({ error: 'Pantalla no válida' });
  }
  try {
    const user = await User.findByIdAndUpdate(req.user?._id, { $set: { lastView: view } }).select('_id');
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });
    res.json({ view });
  } catch {
    res.status(500).json({ error: 'Error al guardar la última pantalla' });
  }
};
