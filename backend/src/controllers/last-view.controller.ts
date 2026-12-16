import type { Response } from 'express';
import { User } from '../models/User';
import { isLastView } from '../data/app-views';

/**
 * Última pantalla del usuario, para abrirla en su siguiente acceso desde cualquier dispositivo.
 * Con el navegador que la guardó y la fecha, el frontend decide si es más reciente que la suya.
 */
const FIELDS = 'lastView lastViewDevice lastViewAt';

const toLastView = (user: any) => ({
  view: isLastView(user?.lastView) ? user.lastView : null,
  device: typeof user?.lastViewDevice === 'string' ? user.lastViewDevice : null,
  updatedAt: user?.lastViewAt instanceof Date ? user.lastViewAt.toISOString() : null
});

const isDevice = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 64;

/** GET /api/users/me/last-view → `{ view, device, updatedAt }` */
export const getLastView = async (req: any, res: Response) => {
  try {
    const user = await User.findById(req.user?._id).select(FIELDS);
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });
    res.json(toLastView(user));
  } catch {
    res.status(500).json({ error: 'Error al cargar la última pantalla' });
  }
};

/** PUT /api/users/me/last-view — `{ view, device? }`. La administración solo la guarda un administrador. */
export const updateLastView = async (req: any, res: Response) => {
  const { view, device } = req.body ?? {};
  if (!isLastView(view) || (view === 'admin' && req.user?.role !== 'admin')) {
    return res.status(400).json({ error: 'Pantalla no válida' });
  }
  const update = { lastView: view, lastViewDevice: isDevice(device) ? device : null, lastViewAt: new Date() };
  try {
    const user = await User.findByIdAndUpdate(req.user?._id, { $set: update }, { returnDocument: 'after' }).select(FIELDS);
    if (!user) return res.status(404).json({ error: 'Usuario no encontrado' });
    res.json(toLastView(user));
  } catch {
    res.status(500).json({ error: 'Error al guardar la última pantalla' });
  }
};
