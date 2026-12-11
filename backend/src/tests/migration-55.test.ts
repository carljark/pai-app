import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import mongoose from 'mongoose';
import { connectDB, closeDB, clearDB } from './testSetup';
import { Notification } from '../models/Notification';
import { Project } from '../models/Project';
import { up } from '../migrations/55_codigos_notificaciones';

beforeAll(async () => await connectDB());
afterAll(async () => await closeDB());
beforeEach(async () => await clearDB());

const INVALID_KEY = 'Fallaron todos los proveedores de IA. La clave de API de OpenRouter no es válida o ha caducado. Avisa al administrador para que la renueve.';

const notification = (fields: object) =>
  Notification.create({ projectId: new mongoose.Types.ObjectId(), type: 'PROJECT_STATUS', message: 'm', status: 'en_cola', ...fields });

describe('Migración 55: códigos de notificaciones y errores', () => {
  it('deduce kind del título y el código del error, sin tocar los textos y de forma idempotente', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const queued = await notification({ title: 'Proyecto en Cola' });
    const requeued = await notification({ title: 'Proyecto en Cola (Reintento)' });
    const custom = await notification({ title: 'Mi proyecto' });
    const alreadyCoded = await notification({ title: 'Generando Proyecto', kind: 'queued' });
    const failed = await notification({
      title: 'Error de Generación', status: 'error', message: `Error al generar el proyecto: ${INVALID_KEY}`
    });
    const failedByMessage = await notification({
      title: 'Error de Generación', status: 'error', message: 'Error al generar el proyecto: Timeout en Gemini (20m)'
    });
    const project = await Project.create({ status: 'error', errorDetail: 'Fallaron todos los proveedores de IA. Último error: HTTP 503' });
    const unknown = await Project.create({ status: 'error', errorDetail: 'Error raro' });

    await up();
    await up();

    const read = async (doc: any) => (await Notification.findById(doc._id).lean()) as any;
    expect((await read(queued)).kind).toBe('queued');
    expect((await read(requeued)).kind).toBe('requeued');
    expect((await read(custom)).kind).toBeUndefined();
    expect((await read(alreadyCoded)).kind).toBe('queued');
    const failedDoc = await read(failed);
    expect(failedDoc.kind).toBe('error');
    expect(failedDoc.errorCode).toBe('AI_INVALID_KEY');
    expect(failedDoc.errorParams).toEqual({ providers: ['openrouter'] });
    expect(failedDoc.message).toBe(`Error al generar el proyecto: ${INVALID_KEY}`);
    expect((await read(failedByMessage)).errorParams).toEqual({ provider: 'gemini' });

    const projectDoc = (await Project.findById(project._id).lean()) as any;
    expect(projectDoc.errorCode).toBe('AI_ALL_FAILED');
    expect(projectDoc.errorParams).toEqual({ lastError: 'HTTP 503' });
    expect(projectDoc.errorDetail).toBe('Fallaron todos los proveedores de IA. Último error: HTTP 503');
    expect(((await Project.findById(unknown._id).lean()) as any).errorCode).toBeUndefined();
  });
});
