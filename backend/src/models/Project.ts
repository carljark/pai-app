import mongoose from 'mongoose';
import { DEFAULT_TIPO_NIVEL, NIVEL_IDS } from '../data/niveles';

export const CONTENT_LANGUAGES = ['castellano', 'catalan'] as const;
export type ContentLanguage = (typeof CONTENT_LANGUAGES)[number];

/**
 * Versión del contenido en otro idioma. `sourceVersion` es el `contentVersion` del original
 * que se tradujo: si el original cambia después, la traducción queda desactualizada.
 */
const TranslationSchema = new mongoose.Schema({
  rawText: String,
  sourceVersion: Number,
  translatedAt: Date,
  editedAt: Date,
  /** Estado de la última traducción solicitada; `traduciendo` actúa como bloqueo. */
  status: { type: String, enum: ['traduciendo', 'completada', 'error'] },
  startedAt: Date,
  error: String
}, { _id: false });

/** Valoración de un aspecto del proyecto en la revisión con IA (ver documentation/revision_automatica_proyectos.md). */
const ReviewDimensionSchema = new mongoose.Schema({
  id: String,
  score: Number,
  justification: String,
  suggestions: [String],
  section: String
}, { _id: false });

/**
 * Última revisión con IA del original. `contentVersion` es la versión revisada: si el proyecto
 * cambia después, la revisión queda desactualizada. `revisando` actúa como bloqueo.
 */
const ReviewSchema = new mongoose.Schema({
  status: { type: String, enum: ['revisando', 'completada', 'error'] },
  startedAt: Date,
  finishedAt: Date,
  contentVersion: Number,
  language: String,
  usedModel: String,
  overall: Number,
  summary: String,
  dimensions: [ReviewDimensionSchema],
  /** Sugerencias ya aplicadas (`aspecto:índice`); una revisión nueva empieza sin ninguna. */
  applied: { type: [String], default: undefined },
  error: String
}, { _id: false });

const ProjectSchema = new mongoose.Schema({
  title: String,
  modules: [String],
  ras: [String],
  /** Criterios de evaluación elegidos por CE (ESO y PDC); sin ellos se usan todos los del curso. */
  criteriosSeleccionados: [{ _id: false, ce: String, ids: [String] }],
  methodology: String,
  /** Nivel educativo; los valores válidos salen del catálogo `data/niveles.ts`. */
  tipoNivel: { type: String, enum: NIVEL_IDS as string[], default: DEFAULT_TIPO_NIVEL },
  courseLevel: String,
  status: { type: String, enum: ['en_cola', 'generando', 'borrador', 'publicado', 'error'], default: 'en_cola' },
  generatedContent: {
    rawText: String,
    jsonStructure: Object
  },
  /** Idioma en el que se generó (y se edita) `generatedContent`. */
  language: { type: String, enum: CONTENT_LANGUAGES, default: 'castellano' },
  /** Se incrementa cada vez que cambia el texto original. */
  contentVersion: { type: Number, default: 0 },
  translations: {
    castellano: TranslationSchema,
    catalan: TranslationSchema
  },
  review: ReviewSchema,
  aiPrompt: String,
  aiInstruction: String,
  extraInstructions: String,
  errorDetail: String,
  /** Código estable del error de IA y sus parámetros (tarea 273); el frontend traduce por él. */
  errorCode: String,
  errorParams: mongoose.Schema.Types.Mixed,
  generationStartedAt: Date,
  generationTimeMs: Number,
  aiProvider: { type: String, enum: ['gemini', 'openrouter'], default: 'openrouter' },
  aiModel: String,
  aiPromptChars: Number,
  aiInstructionChars: Number,
  usedAiProvider: String,
  usedModel: String,
  phase: String,
  errorCascadeLog: { type: String },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  collaborators: [{
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    addedAt: { type: Date, default: Date.now }
  }],
  /** Turno de edición: quien lo tiene vigente es el único que puede modificar el proyecto. */
  editLock: {
    type: new mongoose.Schema({
      userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      userName: String,
      expiresAt: Date
    }, { _id: false }),
    default: undefined
  },
  /** Id del proyecto original si llegó por importación (evita duplicarlo al reimportar). */
  importSourceId: { type: String, index: true },
  importedAt: Date,
  /** Proyecto del que se copió (POST /api/projects/:id/clone). */
  clonedFrom: { type: mongoose.Schema.Types.ObjectId, ref: 'Project' },
  /** Proyecto de ejemplo de la visita guiada: de solo lectura y fuera de los listados. */
  isExample: { type: Boolean, default: false, index: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

export const Project = mongoose.model('Project', ProjectSchema);

/** Filtro que deja fuera el proyecto de ejemplo de los listados y consultas de proyectos. */
export const NOT_EXAMPLE = { isExample: { $ne: true } } as const;
