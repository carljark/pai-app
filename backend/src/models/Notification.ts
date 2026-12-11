import mongoose from 'mongoose';

const NotificationSchema = new mongoose.Schema({
  projectId: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  /** Destinatario de una notificación personal (invitaciones); sin él la ven todos. */
  recipientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  userName: { type: String, default: 'Profesor' },
  userEmail: { type: String },
  type: { type: String, required: true }, // 'PROJECT_STATUS' | 'PROJECT_COMPLETED' | 'PROJECT_ERROR' | 'PROJECT_INVITATION' | 'INFO'
  title: { type: String, required: true },
  message: { type: String, required: true },
  modules: [String],
  rasCount: { type: Number, default: 0 },
  phase: { type: String }, // 'analizando' | 'reintentando'
  status: { type: String, required: true }, // 'en_cola' | 'generando' | 'borrador' | 'error' | 'publicado'
  generationTimeMs: { type: Number },
  generationStartedAt: { type: Date },
  errorDetail: { type: String },
  /** Tarea 273: el frontend traduce por estos códigos, no por `title`/`errorDetail`. */
  kind: { type: String }, // 'queued' | 'requeued' | 'generating' | 'generated' | 'error'
  errorCode: { type: String }, // 'AI_INVALID_KEY' | 'AI_ALL_FAILED' | 'AI_TIMEOUT'
  errorParams: { type: mongoose.Schema.Types.Mixed },
  readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

export const Notification = mongoose.model('Notification', NotificationSchema);
