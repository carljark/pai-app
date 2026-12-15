import { describe, it, expect } from 'vitest';
import { app } from '../server';
import { requestLog } from '../middlewares/request-log.middleware';

/** Capa que atiende rutas: una ruta (`app.get`…) o un router montado (`app.use('/x', router)`). */
const servesRoutes = (layer: any): boolean => Boolean(layer.route) || Array.isArray(layer.handle?.stack);

describe('Cobertura del registro de peticiones', () => {
  const stack: any[] = (app as any).router.stack;
  const position = stack.findIndex((layer) => layer.handle === requestLog);

  it('el middleware de registro está montado en la app', () => {
    expect(position).toBeGreaterThanOrEqual(0);
  });

  it('va delante de todas las rutas y routers, presentes y futuros', () => {
    // Delante solo puede haber middlewares sin rutas (CORS); cualquier ruta nueva se monta detrás
    expect(stack.slice(0, position).some(servesRoutes)).toBe(false);
    const routeLayers = stack.slice(position + 1).filter(servesRoutes);
    expect(routeLayers.length).toBeGreaterThan(10);
  });
});
