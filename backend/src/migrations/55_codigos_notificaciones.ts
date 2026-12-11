import { Notification } from '../models/Notification';
import { Project } from '../models/Project';
import { errorCodeFromText } from '../services/ai-error-code';
import type { NotificationKind } from '../services/queue-notifications';

/**
 * Tarea 273: rellena `kind` y `errorCode`/`errorParams` en las notificaciones y proyectos
 * guardados antes de que el backend enviara códigos, deduciéndolos del texto en castellano con
 * las mismas reglas que usaba el frontend. Así el frontend traduce solo por código.
 *
 * Solo rellena campos vacíos y no toca `title`, `message` ni `errorDetail`: se puede reejecutar.
 */
export const KIND_BY_TITLE: Record<string, NotificationKind> = {
  'Proyecto en Cola': 'queued',
  'Proyecto en Cola (Reintento)': 'requeued',
  'Generando Proyecto': 'generating',
  'Proyecto Generado': 'generated',
  'Error de Generación': 'error'
};

const NO_ERROR_CODE = { $in: [null, ''] };

async function fillNotificationKinds(): Promise<number> {
  let total = 0;
  for (const [title, kind] of Object.entries(KIND_BY_TITLE)) {
    const res = await Notification.updateMany({ title, kind: { $in: [null, ''] } }, { $set: { kind } });
    total += res.modifiedCount;
  }
  return total;
}

/** Asigna el código deducido del texto a cada documento con error y sin código. */
async function fillErrorCodes(model: any, filter: object, textOf: (doc: any) => string | undefined): Promise<number> {
  const docs = await model.find({ ...filter, errorCode: NO_ERROR_CODE }).select('errorDetail message status').lean();
  let total = 0;
  for (const doc of docs) {
    const code = errorCodeFromText(textOf(doc));
    if (!code) continue;
    await model.updateOne({ _id: doc._id }, { $set: code });
    total++;
  }
  return total;
}

export const up = async () => {
  const kinds = await fillNotificationKinds();
  const notifErrors = await fillErrorCodes(Notification, { status: 'error' }, doc => doc.errorDetail || doc.message);
  const projectErrors = await fillErrorCodes(Project, { status: 'error' }, doc => doc.errorDetail);
  console.log(`[Migración 55] kind en ${kinds} notificaciones; código de error en ${notifErrors} notificaciones y ${projectErrors} proyectos.`);
};
