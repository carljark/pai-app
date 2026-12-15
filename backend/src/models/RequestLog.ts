import mongoose from 'mongoose';

const { Mixed, ObjectId } = mongoose.Schema.Types;

/**
 * Registro permanente de cada petición a la API (sin caducidad). Entrada y salida pasan antes por
 * `services/log-sanitizer.ts`. Ver documentation/registro_actividad.md.
 */
const RequestLogSchema = new mongoose.Schema({
  requestId: { type: String, required: true },
  /** Petición MCP que originó esta llamada interna. */
  parentRequestId: { type: String },
  userId: { type: ObjectId, ref: 'User' },
  /** Instantánea del usuario en el momento de la petición. */
  userEmail: { type: String },
  role: { type: String },
  /** `web`, `mcp` (servidor MCP), `mcp-interno` (llamadas de sus herramientas) u `oauth`. */
  source: { type: String },
  method: { type: String, required: true },
  /** Patrón de la ruta, p. ej. `/api/projects/:id`; vacío si ninguna ruta la atendió. */
  route: { type: String },
  /** Ruta concreta, sin query. */
  path: { type: String },
  projectId: { type: ObjectId, ref: 'Project' },
  params: { type: Mixed },
  query: { type: Mixed },
  body: { type: Mixed },
  files: { type: Mixed },
  status: { type: Number },
  response: { type: Mixed },
  responseType: { type: String },
  responseBytes: { type: Number },
  durationMs: { type: Number },
  /** La conexión se cerró antes de terminar la respuesta (p. ej. un stream SSE). */
  aborted: { type: Boolean },
  ip: { type: String },
  userAgent: { type: String },
  /** Datos personales borrados al eliminar la cuenta del usuario. */
  anonymized: { type: Boolean },
  createdAt: { type: Date, default: Date.now }
}, { versionKey: false, minimize: false });

RequestLogSchema.index({ createdAt: -1 });
RequestLogSchema.index({ userId: 1, createdAt: -1 });
RequestLogSchema.index({ route: 1, createdAt: -1 });
RequestLogSchema.index({ projectId: 1, createdAt: -1 });
RequestLogSchema.index({ requestId: 1 });

export const RequestLog = mongoose.model('RequestLog', RequestLogSchema);
