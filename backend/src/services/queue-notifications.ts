/**
 * Avisos de la cola de generación: eventos SSE al autor y notificación general del proyecto.
 *
 * Cada notificación lleva su `kind` y, si es un error, `errorCode`/`errorParams` (tarea 273):
 * el frontend traduce por esos códigos. `title` y `message` siguen en castellano para el
 * registro y los clientes antiguos.
 */
import { sendToUser } from './sse.service';
import { syncProjectNotification, toProjectSummary } from './notification.service';

export type NotificationKind = 'queued' | 'requeued' | 'generating' | 'generated' | 'error';

/** Código del error del proyecto, solo si lo tiene. */
const errorCodeFields = (project: any) =>
  project.errorCode ? { errorCode: project.errorCode, errorParams: project.errorParams ?? {} } : {};

export async function notifyProjectSuccess(project: any, generationTimeMs: number) {
  const userId = project.userId?.toString();
  if (userId) {
    sendToUser(userId, { type: 'PROJECT_COMPLETED', projectId: project._id, project: toProjectSummary(project), status: project.status, generationTimeMs });
  }
  await syncProjectNotification(project, {
    type: 'PROJECT_COMPLETED',
    kind: 'generated',
    title: 'Proyecto Generado',
    message: `El proyecto se ha generado satisfactoriamente (${(generationTimeMs / 1000).toFixed(1)}s).`
  });
}

export async function notifyProjectError(project: any, generationTimeMs: number) {
  const userId = project.userId?.toString();
  if (userId) {
    sendToUser(userId, { type: 'PROJECT_ERROR', projectId: project._id, error: project.errorDetail, ...errorCodeFields(project), generationTimeMs });
  }
  await syncProjectNotification(project, {
    type: 'PROJECT_ERROR',
    kind: 'error',
    title: 'Error de Generación',
    message: `Error al generar el proyecto: ${project.errorDetail}`,
    errorDetail: project.errorDetail
  });
}

export function createPhaseNotifier(project: any) {
  return async (phase: 'analizando' | 'reintentando', provider: string) => {
    project.phase = phase;
    const msg = phase === 'reintentando' ? `Reintentando con ${provider}...` : 'Analizando...';
    await syncProjectNotification(project, {
      type: 'PROJECT_STATUS',
      kind: 'generating',
      title: 'Generando Proyecto',
      message: msg,
      phase
    });
  };
}

export async function notifyGenerationStarted(project: any) {
  const userId = project.userId?.toString();
  if (userId) {
    sendToUser(userId, {
      type: 'PROJECT_STATUS',
      projectId: project._id,
      status: 'generando',
      phase: 'analizando',
      generationStartedAt: project.generationStartedAt
    });
  }
  await syncProjectNotification(project, {
    type: 'PROJECT_STATUS',
    kind: 'generating',
    title: 'Generando Proyecto',
    message: 'Analizando...',
    phase: 'analizando'
  });
}
