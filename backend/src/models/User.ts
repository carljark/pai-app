import mongoose from 'mongoose';

const UserSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password: { type: String, required: true },
  name: { type: String, required: true },
  role: { type: String, enum: ['pending', 'teacher', 'admin'], default: 'pending' },
  canUseAi: { type: Boolean, default: true },
  /** Bienvenida y visitas guiadas (ver documentation/visita_guiada.md). */
  onboarding: {
    welcomeDismissed: { type: Boolean, default: false },
    completedTours: { type: [String], default: [] }
  },
  /** Última pantalla abierta (ver documentation/ultima_pantalla_usuario.md). */
  lastView: { type: String },
  /** Navegador desde el que se guardó (id aleatorio del frontend) y cuándo. */
  lastViewDevice: { type: String },
  lastViewAt: { type: Date },
  /** Proyecto abierto en el taller, si la última pantalla es el taller. */
  lastViewProject: { type: String },
  /** Invitado desde el panel y aún sin contraseña elegida. */
  invitePending: { type: Boolean, default: false },
  /** Enlace de un solo uso (invitación o recuperación): solo el SHA-256 del token y su caducidad. */
  accessTokenHash: { type: String, select: false },
  accessTokenPurpose: { type: String, enum: ['invite', 'reset'], select: false },
  accessTokenExpires: { type: Date, select: false },
  createdAt: { type: Date, default: Date.now }
});

export const User = mongoose.model('User', UserSchema);
