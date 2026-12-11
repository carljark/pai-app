import { Project } from '../models/Project';
import { ActivityLog } from '../models/ActivityLog';
import { generateAiContentWithFallback } from '../services/ai.service';
import { resolveProvider } from '../data/ai-models';
import { generateProjectBySections, isSectionedGenerationEnabled } from './sectioned-generation.service';
import { errorCodeOf } from './ai-error-code';
import { createPhaseNotifier, notifyGenerationStarted, notifyProjectError, notifyProjectSuccess } from './queue-notifications';

let isProcessing = false;

export async function initQueue() {
  try {
    const restored = await Project.updateMany(
      { status: 'generando' },
      { status: 'en_cola', $unset: { generationStartedAt: 1 } }
    );
    if (restored.modifiedCount > 0) {
      console.log(`[Queue] Restaurados ${restored.modifiedCount} proyectos atascados en 'generando' a 'en_cola'.`);
    }
    processQueue().catch(console.error);
  } catch (err) {
    console.error('[Queue] Error al inicializar la cola:', err);
  }
}

async function saveProjectSuccess(
  project: any,
  text: string,
  generationTimeMs: number,
  fallbackUsed = false,
  model?: string,
  cascadeLog?: string[]
) {
  const modelNote = model ? ` | modelo: ${model}` : '';
  const providerNote = fallbackUsed ? `(fallback: ${project.usedAiProvider}${modelNote})` : `(${project.usedAiProvider || 'openrouter'}${modelNote})`;
  console.log(`[Queue/AI] Proyecto "${project.title}" (${project._id}) generado por ${providerNote} en ${generationTimeMs}ms.`);
  project.status = 'borrador';
  project.phase = undefined;
  project.generationTimeMs = generationTimeMs;
  project.generatedContent = { rawText: text };
  project.usedModel = model;
  project.aiPrompt = undefined;
  project.aiInstruction = undefined;
  project.updatedAt = new Date();
  await project.save();

  await new ActivityLog({
    userId: project.userId,
    action: 'GENERATE_PROJECT',
    projectId: project._id,
    details: {
      generationTimeMs,
      title: project.title,
      provider: project.usedAiProvider,
      fallbackUsed,
      model,
      cascadeLog,
      promptChars: project.aiPromptChars,
      instructionChars: project.aiInstructionChars
    }
  }).save();
}

async function handleProjectSuccess(
  project: any,
  text: string,
  generationTimeMs: number,
  fallbackUsed = false,
  model?: string,
  cascadeLog?: string[]
) {
  await saveProjectSuccess(project, text, generationTimeMs, fallbackUsed, model, cascadeLog);
  await notifyProjectSuccess(project, generationTimeMs);
}

/**
 * `errorCascadeLog` es un String en el esquema: la cascada (array) se guarda como texto,
 * una línea por intento. Asignar el array directamente hacía fallar el `save()` y el
 * proyecto se quedaba para siempre en «generando».
 */
function formatCascadeLog(error: any): string {
  if (Array.isArray(error?.cascadeLog)) return error.cascadeLog.join('\n');
  return error?.cascadeLog || JSON.stringify(error);
}

async function saveProjectError(project: any, error: any, generationTimeMs: number) {
  console.error(`[Queue/AI] Error al generar proyecto "${project.title}" (${project._id}) tras ${generationTimeMs}ms:`, error);
  project.status = 'error';
  project.phase = undefined;
  project.generationTimeMs = generationTimeMs;
  project.errorDetail = error?.message || error?.toString();
  const code = errorCodeOf(error);
  project.errorCode = code?.errorCode;
  project.errorParams = code?.errorParams;
  project.errorCascadeLog = formatCascadeLog(error);
  project.updatedAt = new Date();
  await project.save();

  await new ActivityLog({
    userId: project.userId,
    action: 'ERROR_GENERATE_PROJECT',
    projectId: project._id,
    details: {
      error: project.errorDetail,
      generationTimeMs,
      title: project.title,
      errorCascadeLog: project.errorCascadeLog,
      cascadeLog: Array.isArray(error?.cascadeLog) ? error.cascadeLog : undefined
    }
  }).save();
}

async function handleProjectError(project: any, error: any, generationTimeMs: number) {
  await saveProjectError(project, error, generationTimeMs);
  await notifyProjectError(project, generationTimeMs);
}

async function startProjectGeneration(project: any) {
  project.status = 'generando';
  project.phase = 'analizando';
  project.generationStartedAt = new Date();
  await project.save();
  await notifyGenerationStarted(project);
}

/** Por partes (esqueleto + partes en paralelo) salvo que `SECTIONED_GENERATION=false`. */
function generateProjectContent(project: any, notifyPhase: ReturnType<typeof createPhaseNotifier>) {
  const prompt = project.aiPrompt || '';
  const instruction = project.aiInstruction || '';
  const provider = resolveProvider(project.aiProvider);
  if (!isSectionedGenerationEnabled()) {
    return generateAiContentWithFallback(prompt, instruction, provider, notifyPhase, project.aiModel);
  }
  return generateProjectBySections({
    prompt, instruction, provider, onPhaseChange: notifyPhase,
    ...(project.aiModel ? { model: project.aiModel } : {}),
    ...(project.language ? { language: project.language } : {})
  });
}

async function executeProjectGeneration(project: any) {
  await startProjectGeneration(project);
  const notifyPhase = createPhaseNotifier(project);
  const startTime = Date.now();

  try {
    const result = await generateProjectContent(project, notifyPhase);
    project.usedAiProvider = result.provider;
    await handleProjectSuccess(project, result.text, Date.now() - startTime, result.fallbackUsed, result.model, result.cascadeLog);
  } catch (error: any) {
    await handleProjectError(project, error, Date.now() - startTime);
  }
}

export async function processQueue() {
  if (isProcessing) return;
  isProcessing = true;

  try {
    while (true) {
      const nextProject = await Project.findOneAndUpdate(
        { status: 'en_cola' },
        { status: 'generando', generationStartedAt: new Date() },
        { sort: { createdAt: 1 }, returnDocument: 'after' }
      );
      if (!nextProject) break;
      await executeProjectGeneration(nextProject);
    }
  } catch (err) {
    console.error('Error in Queue Worker:', err);
  } finally {
    isProcessing = false;
  }
}
