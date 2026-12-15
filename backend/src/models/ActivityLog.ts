import mongoose from 'mongoose';
import { actorOf, currentRequest } from '../services/request-context';

const ActivityLogSchema = new mongoose.Schema({
  // Opcional: un inicio de sesión fallido no tiene usuario
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  action: { type: String, required: true }, // 'GENERATE_PROJECT', 'DELETE_PROJECT', 'LOGIN', etc.
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
  details: { type: mongoose.Schema.Types.Mixed }, // Para guardar tiempos de generación u otros datos JSON
  /** Petición (`RequestLog.requestId`) en la que se produjo el evento. */
  requestId: { type: String },
  createdAt: { type: Date, default: Date.now }
});

// Registro de cambios de un proyecto (GET /api/projects/:id/changes)
ActivityLogSchema.index({ projectId: 1, createdAt: -1 });
// Consulta de la actividad en el panel de administración
ActivityLogSchema.index({ createdAt: -1 });
ActivityLogSchema.index({ userId: 1, createdAt: -1 });
ActivityLogSchema.index({ requestId: 1 });

/**
 * Enlaza cada evento con su petición sin tocar a quien lo escribe. Se exige que el usuario coincida:
 * una cola arrancada dentro de la petición de otro usuario no debe heredar su `requestId`.
 */
ActivityLogSchema.pre('save', function () {
  const ctx = currentRequest();
  if (!ctx || this.requestId) return;
  const actorId = actorOf(ctx.req)?._id;
  if (!actorId || !this.userId || String(actorId) === String(this.userId)) this.requestId = ctx.requestId;
});

export const ActivityLog = mongoose.model('ActivityLog', ActivityLogSchema);
