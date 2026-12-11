import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import { app } from '../server';
import { connectDB, closeDB, clearDB } from './testSetup';
import { createTestUser } from './testUtils';
import mongoose from 'mongoose';
import { Project } from '../models/Project';
import { Notification } from '../models/Notification';
import { ActivityLog } from '../models/ActivityLog';
import { FpbMatch } from '../models/FpbMatch';
import { CE } from '../models/CE';
import { formatCriterion, filterCriteriaByCourse, officialRaCode, findSelectedRa, describeRaForPrompt, buildApprovedProjectsContext, describeTargetCourse, APPROVED_PROJECT_TEXT_LIMIT, MAX_APPROVED_PROJECTS } from '../controllers/project.controller';

vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    interactions = {
      create: vi.fn().mockResolvedValue({
        output_text: '# Mocked Project\nEsto es un proyecto de prueba generado por IA.'
      })
    }
  }
}));

beforeAll(async () => await connectDB());
afterAll(async () => await closeDB());
beforeEach(async () => await clearDB());

describe('Projects Endpoints', () => {
  it('POST /api/projects/generate - Debería generar un proyecto (MOCK AI)', async () => {
    const { token } = await createTestUser('teacher', 'prof@test.com');
    const res = await request(app)
      .post('/api/projects/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Proyecto IA',
        modules: ['M1'],
        ras: ['RA1'],
        methodology: 'ABP',
        tipoNivel: 'FP_BASICA',
        contextInfo: 'Contexto',
        aiModel: 'gemini-3.8-flash'
      });
    
    expect(res.status).toBe(202);
    expect(res.body.project.status).toBe('en_cola');
    expect(res.body.project.aiModel).toBe('gemini-3.8-flash');
  });

  it('POST /api/projects/generate - Debería pedir rúbrica global, rúbricas por módulo y anexos imprimibles', async () => {
    const { token } = await createTestUser('teacher', 'prof_rubricas@test.com');
    const res = await request(app)
      .post('/api/projects/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Rúbricas', modules: ['M1', 'M2'], selectedRas: ['RA1'], methodology: 'ABP', tipoNivel: 'FP_BASICA' });

    expect(res.status).toBe(202);
    expect(res.body.project.aiInstruction).toContain('REGLA CRÍTICA INQUEBRANTABLE SOBRE LAS RÚBRICAS');
    expect(res.body.project.aiInstruction).toContain('rúbrica global del proyecto');
    expect(res.body.project.aiInstruction).toContain('rúbrica independiente por cada módulo profesional');
    expect(res.body.project.aiInstruction).toContain('REGLA CRÍTICA INQUEBRANTABLE SOBRE LOS ANEXOS IMPRIMIBLES');
    expect(res.body.project.aiInstruction).toContain('Anexo 1, Anexo 2');
  });

  it('POST /api/projects/generate - Debería incluir extraInstructions en el prompt y en el modelo', async () => {
    const { token } = await createTestUser('teacher', 'prof_extra@test.com');
    const res = await request(app)
      .post('/api/projects/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Proyecto Con Extras',
        modules: ['M1'],
        selectedRas: ['RA1'],
        methodology: 'ABP',
        tipoNivel: 'FP_BASICA',
        extraInstructions: 'Enfocar en sostenibilidad y uso de Canva'
      });
    
    expect(res.status).toBe(202);
    expect(res.body.project.extraInstructions).toBe('Enfocar en sostenibilidad y uso de Canva');
    expect(res.body.project.aiPrompt).toContain('--- INSTRUCCIONES EXTRA DEL DOCENTE (OBLIGATORIAS) ---');
    expect(res.body.project.aiPrompt).toContain('Enfocar en sostenibilidad y uso de Canva');
    expect(res.body.project.aiInstruction).toContain('REGLA SOBRE INSTRUCCIONES EXTRA DEL DOCENTE');
  });

  it('POST /api/projects/generate - Debería incluir instrucción de Carpeta de Aprendizaje (CA) para FPB', async () => {
    const { token } = await createTestUser('teacher', 'prof_fpb_ca@test.com');
    
    // Castellano
    let res = await request(app)
      .post('/api/projects/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Proyecto FPB CA',
        modules: ['M1'],
        selectedRas: ['RA1'],
        methodology: 'ABP',
        tipoNivel: 'FP_BASICA',
        language: 'castellano'
      });
    expect(res.status).toBe(202);
    expect(res.body.project.aiInstruction).toContain('CARPETA DE APRENDIZAJE (CA)');
    expect(res.body.project.aiInstruction).toContain('Evidencia o documento a archivar');

    await Project.deleteMany({});

    // Catalán
    res = await request(app)
      .post('/api/projects/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Projecte FPB CA Valencià',
        modules: ['M1'],
        selectedRas: ['RA1'],
        methodology: 'ABP',
        tipoNivel: 'FP_BASICA',
        language: 'catalan'
      });
    expect(res.status).toBe(202);
    expect(res.body.project.aiInstruction).toContain("CARPETA D'APRENENTATGE (CA)");
    expect(res.body.project.aiInstruction).toContain('Evidència o document a arxivar');

    await Project.deleteMany({});

    // ESO no debe incluir la regla específica de FPB
    res = await request(app)
      .post('/api/projects/generate')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Proyecto ESO',
        modules: ['M1'],
        selectedRas: ['CE1'],
        methodology: 'ABP',
        tipoNivel: 'DIVERSIFICACION_CURRICULAR'
      });
    expect(res.status).toBe(202);
    expect(res.body.project.aiInstruction).not.toContain('CARPETA DE APRENDIZAJE (CA)');
  });

  it('GET /api/projects - Debería listar los proyectos del usuario y soportar mine=true', async () => {
    const { token, user } = await createTestUser('teacher', 'prof2@test.com');
    const { user: otherUser } = await createTestUser('teacher', 'prof_other@test.com');
    const Project = mongoose.model('Project');
    
    await new Project({ title: 'Mi Proyecto Borrador', userId: user._id, status: 'borrador' }).save();
    await new Project({ title: 'Proyecto Publicado Ajeno', userId: otherUser._id, status: 'publicado' }).save();
    await new Project({ title: 'Proyecto Borrador Ajeno', userId: otherUser._id, status: 'borrador' }).save();

    // Sin mine=true: ve TODOS los proyectos (3 proyectos)
    let res = await request(app).get('/api/projects').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.length).toBe(3);
    expect(res.body.some((p: any) => p.title === 'Mi Proyecto Borrador')).toBe(true);
    expect(res.body.some((p: any) => p.title === 'Proyecto Publicado Ajeno')).toBe(true);
    expect(res.body.some((p: any) => p.title === 'Proyecto Borrador Ajeno')).toBe(true);

    // Con mine=true: SOLO ve el suyo (1 proyecto)
    res = await request(app).get('/api/projects?mine=true').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.length).toBe(1);
    expect(res.body[0].title).toBe('Mi Proyecto Borrador');
  });

  it('PUT /api/projects/:id - Debería actualizar un proyecto', async () => {
    const { token, user } = await createTestUser('teacher', 'prof3@test.com');
    const Project = mongoose.model('Project');
    const proj = await new Project({ title: 'Antiguo', userId: user._id }).save();

    const res = await request(app)
      .put(`/api/projects/${proj._id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ rawText: 'Nuevo texto', status: 'publicado' });
    
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('publicado');
    expect(res.body.generatedContent.rawText).toBe('Nuevo texto');
  });

  it('GET /api/projects/:id - Debería obtener un proyecto específico', async () => {
    const { token, user } = await createTestUser('teacher', 'prof4@test.com');
    const Project = mongoose.model('Project');
    const proj = await new Project({ title: 'Detalle', userId: user._id }).save();

    const res = await request(app).get(`/api/projects/${proj._id}`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body.title).toBe('Detalle');
  });

  it('GET /api/projects/:id - 404 y acceso global', async () => {
    const { token, user } = await createTestUser('teacher', 'prof5@test.com');
    const { user: user2 } = await createTestUser('teacher', 'prof6@test.com');
    const Project = mongoose.model('Project');
    
    // 404
    const fakeId = new mongoose.Types.ObjectId();
    const res404 = await request(app).get(`/api/projects/${fakeId}`).set('Authorization', `Bearer ${token}`);
    expect(res404.status).toBe(404);

    // 200 - Todos los usuarios pueden ver cualquier proyecto (incluso borradores ajenos)
    const proj = await new Project({ title: 'Otro', userId: user2._id }).save();
    const resOther = await request(app).get(`/api/projects/${proj._id}`).set('Authorization', `Bearer ${token}`);
    expect(resOther.status).toBe(200);
    expect(resOther.body.title).toBe('Otro');

    // 200 si el proyecto de otro profesor está publicado
    const projPub = await new Project({ title: 'Compartido', userId: user2._id, status: 'publicado' }).save();
    const resPub = await request(app).get(`/api/projects/${projPub._id}`).set('Authorization', `Bearer ${token}`);
    expect(resPub.status).toBe(200);
    expect(resPub.body.title).toBe('Compartido');
  });

  it('Errores 500 en endpoints de proyectos', async () => {
    const { token, user } = await createTestUser('teacher', 'prof7@test.com');
    const Project = mongoose.model('Project');
    const fakeId = new mongoose.Types.ObjectId();
    
    let spy: { mockRestore(): void } = vi.spyOn(Project.prototype, 'save').mockRejectedValueOnce(new Error('DB'));
    let res = await request(app).post('/api/projects/generate').set('Authorization', `Bearer ${token}`).send({ title: 'A', modules: [], ras: [], methodology: '', tipoNivel: 'FP', contextInfo: '' });
    expect(res.status).toBe(500);
    spy.mockRestore();

    spy = vi.spyOn(Project, 'find').mockRejectedValueOnce(new Error('DB'));
    res = await request(app).get('/api/projects').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(500);
    spy.mockRestore();

    spy = vi.spyOn(Project, 'findById').mockRejectedValueOnce(new Error('DB'));
    res = await request(app).get(`/api/projects/${fakeId}`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(500);
    spy.mockRestore();

    // updateProject lee primero el proyecto: el fallo de escritura se prueba con uno existente
    const existing = await new Project({ title: 'Existente', userId: user._id }).save();
    spy = vi.spyOn(Project, 'findByIdAndUpdate').mockRejectedValueOnce(new Error('DB'));
    res = await request(app).put(`/api/projects/${existing._id}`).set('Authorization', `Bearer ${token}`).send({ rawText: 'A' });
    expect(res.status).toBe(500);
    spy.mockRestore();

    spy = vi.spyOn(Project, 'findById').mockRejectedValueOnce(new Error('DB'));
    res = await request(app).put(`/api/projects/${fakeId}`).set('Authorization', `Bearer ${token}`).send({ rawText: 'A' });
    expect(res.status).toBe(500);
    spy.mockRestore();

    spy = vi.spyOn(Project, 'findById').mockRejectedValueOnce(new Error('DB'));
    res = await request(app).delete(`/api/projects/${fakeId}`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(500);
    spy.mockRestore();
  });

  it('DELETE /api/projects/:id - Debería borrar el proyecto si es el autor', async () => {
    const { token, user } = await createTestUser('teacher', 'prof8@test.com');
    const Project = mongoose.model('Project');
    const proj = await new Project({ title: 'A borrar', userId: user._id }).save();

    const res = await request(app).delete(`/api/projects/${proj._id}`).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    
    const check = await Project.findById(proj._id);
    expect(check).toBeNull();
  });

  it('DELETE /api/projects/:id - 404 y 403', async () => {
    const { token, user } = await createTestUser('teacher', 'prof9@test.com');
    const { user: user2 } = await createTestUser('teacher', 'prof10@test.com');
    const Project = mongoose.model('Project');
    
    // 404
    const fakeId = new mongoose.Types.ObjectId();
    const res404 = await request(app).delete(`/api/projects/${fakeId}`).set('Authorization', `Bearer ${token}`);
    expect(res404.status).toBe(404);

    // 403 (intentar borrar proyecto de otro siendo teacher)
    const proj = await new Project({ title: 'No tocar', userId: user2._id }).save();
    const res403 = await request(app).delete(`/api/projects/${proj._id}`).set('Authorization', `Bearer ${token}`);
    expect(res403.status).toBe(403);

    // 200 (admin borra el proyecto de otro profesor)
    const { token: adminToken } = await createTestUser('admin', 'el_admin@test.com');
    const resAdmin = await request(app).delete(`/api/projects/${proj._id}`).set('Authorization', `Bearer ${adminToken}`);
    expect(resAdmin.status).toBe(200);
  });

  it('Cobertura de bifurcaciones en Projects', async () => {
    const { token } = await createTestUser('admin', 'admin@projects.com');
    const Project = mongoose.model('Project');
    
    // 1. generateProject sin parámetros opcionales y con proyectos publicados previos
    await new Project({ title: 'Pub', status: 'publicado', generatedContent: { rawText: 'A' } }).save();
    const resGen = await request(app).post('/api/projects/generate').set('Authorization', `Bearer ${token}`).send({ language: 'catalan' });
    expect(resGen.status).toBe(202);
    expect(resGen.body.project.title).toBe('Proyecto Generado');
    expect(resGen.body.project.tipoNivel).toBe('FP_BASICA');
    
    // 2. updateProject sin status
    const proj = await new Project({ title: 'UpdateMe' }).save();
    const resUpd = await request(app).put(`/api/projects/${proj._id}`).set('Authorization', `Bearer ${token}`).send({ rawText: 'B' });
    expect(resUpd.status).toBe(200);
    expect(resUpd.body.status).toBe('borrador');

    // 3. listProjects como admin
    const resList = await request(app).get('/api/projects').set('Authorization', `Bearer ${token}`);
    expect(resList.status).toBe(200);
    expect(resList.body.length).toBeGreaterThan(0);
  });

  it('Cobertura de ActivityLog y criterios RA', async () => {
    const { token } = await createTestUser('teacher', 'actlog@test.com');
    const RA = mongoose.model('RA');
    const CE = mongoose.model('CE');
    const Project = mongoose.model('Project');
    
    // Crear RAs simulados con criterios_es y criterios_ca
    await new RA({ description: 'RA ES', description_es: 'RA ES', criterios_es: ['a)', 'b)'], module: 'Mod A' }).save();
    await new RA({ description_ca: 'RA CA', criterios_es: ['1)', '2)'], criterios_ca: ['cat1', 'cat2'], module_ca: 'Mod B' }).save();
    await new RA({ description_es: 'RA Nulo', module_es: 'Mod C' }).save();

    // Crear CEs simulados
    await new CE({ description_es: 'CE ES', subject: 'Sub A', criterios_es: ['x', 'y'] }).save();
    await new CE({ description_ca: 'CE CA', area: 'Area B', criterios_ca: ['z'], criterios_es: ['z_es'] }).save();
    await new CE({ description_es: 'CE Nulo', subject: 'Sub C' }).save();

    // Generar proyecto con esos RAs y CEs
    const res = await request(app).post('/api/projects/generate').set('Authorization', `Bearer ${token}`).send({
      selectedRas: ['RA ES', 'RA CA', 'RA Nulo', 'CE ES', 'CE CA', 'CE Nulo', 'RA Inventado'],
      language: 'catalan'
    });
    expect(res.status).toBe(202);

    // Limpiar proyectos en cola para evitar 429 (Límite de concurrencia de cola)
    await Project.deleteMany({});

    await Project.deleteMany({});
    // Test ActivityLog error
    const spy = vi.spyOn(Project.prototype, 'save').mockRejectedValueOnce(new Error('Fallo simulado para log'));
    const resErr = await request(app).post('/api/projects/generate').set('Authorization', `Bearer ${token}`).send({ selectedRas: [] });
    expect(resErr.status).toBe(500);
    spy.mockRestore();

    // Test Delete Project con log nulo
    const proj = await new Project({ title: 'A borrar con log' }).save();
    await request(app).delete(`/api/projects/${proj._id}`).set('Authorization', `Bearer ${token}`);
  });

  it('debería rechazar streamUpdates si no hay usuario', async () => {
    const res = await request(app).get('/api/projects/stream');
    expect(res.status).toBe(401);
  });

  it('debería responder 429 si ya hay un proyecto en cola', async () => {
    const { token, user } = await createTestUser('teacher', 'teacher_queue@test.com');
    await new Project({ title: 'En Cola', userId: user._id, status: 'en_cola' }).save();
    
    const res = await request(app).post('/api/projects/generate').set('Authorization', `Bearer ${token}`).send({ selectedRas: [] });
    expect(res.status).toBe(429);
  });

  it('debería responder 429 si excedió el límite diario', async () => {
    const { token, user } = await createTestUser('teacher', 'teacher_limit@test.com');
    const promises = [];
    for (let i = 0; i < 10; i++) {
      promises.push(new ActivityLog({ userId: user._id, action: 'GENERATE_PROJECT' }).save());
    }
    await Promise.all(promises);
    
    const res = await request(app).post('/api/projects/generate').set('Authorization', `Bearer ${token}`).send({ selectedRas: [] });
    expect(res.status).toBe(429);
  });

  it('debería consultar e inyectar coincidencias de FPB si tipoNivel es FP_BASICA', async () => {
    const { token } = await createTestUser('teacher', 'teacher_fpb@test.com');
    const RA = mongoose.model('RA');
    const FpbMatch = mongoose.model('FpbMatch');

    // Crear RAs para FP Básica
    await new RA({ id: '3060_RA1', description: 'RA 3060', module: 'Módulo 3060' }).save();

    // Crear FpbMatch
    await new FpbMatch({
      fileName: 'Prompt Coincidencias.docx',
      title: 'Instrucciones generales',
      rawText: 'Instrucciones generales de prueba',
      type: 'prompt_coincidencias'
    }).save();

    await new FpbMatch({
      fileName: 'Coincidencias_3060.docx',
      title: 'Coincidencias de 3060',
      code: '3060',
      rawText: 'Contenido de coincidencia de prueba',
      type: 'coincidencia'
    }).save();

    const res = await request(app).post('/api/projects/generate').set('Authorization', `Bearer ${token}`).send({
      selectedRas: ['RA 3060'],
      tipoNivel: 'FP_BASICA',
      aiProvider: 'openrouter'
    });
    expect(res.status).toBe(202);
    expect(res.body.project.aiProvider).toBe('openrouter');
  });


  it('POST /api/projects/rewrite - Debería reescribir el proyecto completo con IA', async () => {
    const { token, user } = await createTestUser('teacher', 'teacher_rewrite@test.com');
    const Project = mongoose.model('Project');
    const projectId = (await new Project({ title: 'Reescribir', userId: user._id }).save())._id.toString();

    // Caso éxito: devuelve el nuevo markdown completo
    const res = await request(app)
      .post('/api/projects/rewrite')
      .set('Authorization', `Bearer ${token}`)
      .send({
        projectId,
        context: '# Proyecto Actual con Texto a cambiar aquí',
        instruction: 'Añade una sección de evaluación'
      });
    expect(res.status).toBe(200);
    expect(res.body.newText).toBeDefined();
    expect(res.body.provider).toBeDefined();
    expect(res.body.model).toBeDefined();
    expect(typeof res.body.fallbackUsed).toBe('boolean');

    // Caso éxito con openrouter
    const resOpenRouter = await request(app)
      .post('/api/projects/rewrite')
      .set('Authorization', `Bearer ${token}`)
      .send({
        projectId,
        context: '# Proyecto Actual',
        instruction: 'Añade resumen',
        aiProvider: 'openrouter',
        aiModel: 'mistralai/mistral-7b-instruct:free'
      });
    expect(resOpenRouter.status).toBe(200);
    expect(resOpenRouter.body.provider).toBeDefined();
    expect(resOpenRouter.body.model).toBeDefined();

    // Caso 400 (falta contexto o instrucción)
    const res400_1 = await request(app)
      .post('/api/projects/rewrite')
      .set('Authorization', `Bearer ${token}`)
      .send({ projectId, context: '# Proyecto' });
    expect(res400_1.status).toBe(400);

    const res400_2 = await request(app)
      .post('/api/projects/rewrite')
      .set('Authorization', `Bearer ${token}`)
      .send({ projectId, instruction: 'Mejorar' });
    expect(res400_2.status).toBe(400);

    // Caso 500
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const aiModule = await import('../services/ai.service');
    const spy = vi.spyOn(aiModule, 'generateAiContentWithFallback').mockRejectedValueOnce(new Error('AI Failure'));
    const res500 = await request(app)
      .post('/api/projects/rewrite')
      .set('Authorization', `Bearer ${token}`)
      .send({
        projectId,
        context: '# Proyecto',
        instruction: 'Cambiar'
      });
    expect(res500.status).toBe(500);
    spy.mockRestore();
    consoleSpy.mockRestore();
  });

  it('GET /api/projects/stream - Debería establecer SSE para usuario autenticado', async () => {
    const { user } = await createTestUser('teacher', 'teacher_stream@test.com');
    const { streamUpdates } = await import('../controllers/project.controller');
    
    let closeCallback: any;
    const mockReq = {
      user: user,
      on: vi.fn((event, cb) => {
        if (event === 'close') closeCallback = cb;
      })
    };
    const mockRes = {
      setHeader: vi.fn(),
      flushHeaders: vi.fn(),
      write: vi.fn(),
      status: vi.fn().mockReturnThis(),
      json: vi.fn()
    };

    streamUpdates(mockReq as any, mockRes as any);

    expect(mockRes.setHeader).toHaveBeenCalledWith('Content-Type', 'text/event-stream');
    expect(mockRes.write).toHaveBeenCalled();
    if (closeCallback) closeCallback();
  });

  describe('POST /api/projects/:id/retry', () => {
    it('debería reintentar exitosamente un proyecto con error', async () => {
      const { token, user } = await createTestUser('teacher', 'retry_user@test.com');
      const proj = await new Project({
        title: 'Proyecto Fallido',
        userId: user._id,
        status: 'error',
        errorDetail: 'Timeout en IA',
        errorCode: 'AI_TIMEOUT',
        errorParams: { provider: 'openrouter' },
        tipoNivel: 'FP_BASICA',
        modules: ['M1']
      }).save();
      await Notification.create({
        projectId: proj._id, type: 'PROJECT_ERROR', kind: 'error', title: 'Error de Generación', message: 'x',
        status: 'error', errorCode: 'AI_TIMEOUT', errorParams: { provider: 'openrouter' }
      });

      const res = await request(app)
        .post(`/api/projects/${proj._id}/retry`)
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.project.status).toBe('en_cola');
      expect(res.body.project.errorDetail).toBeUndefined();
      expect(res.body.project.errorCode).toBeUndefined();
      // Tarea 273: la notificación pasa a «reencolado» y pierde el código del error anterior
      const notif = (await Notification.findOne({ projectId: proj._id, recipientId: null }).lean()) as any;
      expect(notif.kind).toBe('requeued');
      expect(notif.errorCode).toBeNull();
      expect(notif.errorParams).toBeNull();
    });

    it('debería devolver 404 si el proyecto no existe', async () => {
      const { token } = await createTestUser('teacher', 'retry_404@test.com');
      const fakeId = new mongoose.Types.ObjectId();
      const res = await request(app)
        .post(`/api/projects/${fakeId}/retry`)
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(404);
    });

    it('debería devolver 403 si el usuario no es el dueño', async () => {
      const { user: owner } = await createTestUser('teacher', 'retry_owner@test.com');
      const { token: otherToken } = await createTestUser('teacher', 'retry_other@test.com');
      const proj = await new Project({
        title: 'Proyecto Ajeno',
        userId: owner._id,
        status: 'error'
      }).save();

      const res = await request(app)
        .post(`/api/projects/${proj._id}/retry`)
        .set('Authorization', `Bearer ${otherToken}`);

      expect(res.status).toBe(403);
    });

    it('debería devolver 400 si el estado no es error', async () => {
      const { token, user } = await createTestUser('teacher', 'retry_not_error@test.com');
      const proj = await new Project({
        title: 'Proyecto OK',
        userId: user._id,
        status: 'borrador'
      }).save();

      const res = await request(app)
        .post(`/api/projects/${proj._id}/retry`)
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(400);
    });

    it('debería devolver 429 si ya tiene un proyecto en cola', async () => {
      const { token, user } = await createTestUser('teacher', 'retry_429@test.com');
      await new Project({
        title: 'Proyecto En Curso',
        userId: user._id,
        status: 'en_cola'
      }).save();

      const failedProj = await new Project({
        title: 'Proyecto Fallido',
        userId: user._id,
        status: 'error'
      }).save();

      const res = await request(app)
        .post(`/api/projects/${failedProj._id}/retry`)
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(429);
    });

    it('debería permitir a un admin reintentar el proyecto de otro usuario con aiPrompt existente', async () => {
      const { user: owner } = await createTestUser('teacher', 'retry_owner2@test.com');
      const { token: adminToken } = await createTestUser('admin', 'retry_admin@test.com');
      const proj = await new Project({
        title: 'Proyecto con Prompt',
        userId: owner._id,
        status: 'error',
        aiPrompt: 'Prompt previo existente',
        aiInstruction: 'Instruccion previa'
      }).save();

      const res = await request(app)
        .post(`/api/projects/${proj._id}/retry`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ aiProvider: 'openrouter' });

      expect(res.status).toBe(200);
      expect(res.body.project.status).toBe('en_cola');
      expect(res.body.project.aiProvider).toBe('openrouter');
      expect(res.body.project.aiPrompt).toBe('Prompt previo existente');

    });

    it('debería devolver 500 si ocurre un fallo en base de datos', async () => {
      const { token } = await createTestUser('teacher', 'retry_err@test.com');
      const spy = vi.spyOn(Project, 'findById').mockRejectedValueOnce(new Error('DB connection lost'));

      const res = await request(app)
        .post('/api/projects/64b1f2e8e4b0a1a2b3c4d5e6/retry')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(500);
      expect(res.body.error).toBe('DB connection lost');
      spy.mockRestore();
    });
  });

  describe('Course Level & Criteria Filtering', () => {
    it('formatCriterion debería formatear correctamente strings y objetos', () => {
      expect(formatCriterion(null)).toBe('');
      expect(formatCriterion(undefined)).toBe('');
      expect(formatCriterion('  Criterio texto simple  ')).toBe('Criterio texto simple');
      expect(formatCriterion({ criterio_id: '3º ESO - 1.1', description: 'Analizar conceptos' })).toBe('3º ESO - 1.1: Analizar conceptos');
      expect(formatCriterion({ description: 'Solo descripción' })).toBe('Solo descripción');
      expect(formatCriterion({ criterio_id: 'Solo ID' })).toBe('Solo ID');
      expect(formatCriterion(123)).toBe('123');
    });

    it('filterCriteriaByCourse debería filtrar criterios según el curso correspondiente', () => {
      const criteriaList = [
        { criterio_id: '3º ESO - 1.1', description: 'Criterio para 3º' },
        { criterio_id: '4º ESO - 1.1', description: 'Criterio para 4º' },
        { criterio_id: '1.2 (3º ESO)', description: 'Criterio 1.2 tercero' },
        { criterio_id: '1.2 (4º ESO)', description: 'Criterio 1.2 cuarto' },
        { criterio_id: 'CA 1.1', description: 'Criterio transversal sin curso' },
        'Texto libre sin curso'
      ];

      // Filtro para 3º ESO
      const filtered3 = filterCriteriaByCourse(criteriaList, '3º');
      expect(filtered3).toHaveLength(4);
      expect(filtered3.map(c => typeof c === 'string' ? c : c.criterio_id)).toEqual([
        '3º ESO - 1.1',
        '1.2 (3º ESO)',
        'CA 1.1',
        'Texto libre sin curso'
      ]);

      // Filtro para 4º ESO
      const filtered4 = filterCriteriaByCourse(criteriaList, '4º');
      expect(filtered4).toHaveLength(4);
      expect(filtered4.map(c => typeof c === 'string' ? c : c.criterio_id)).toEqual([
        '4º ESO - 1.1',
        '1.2 (4º ESO)',
        'CA 1.1',
        'Texto libre sin curso'
      ]);

      // Sin nivel o sin digito
      expect(filterCriteriaByCourse(criteriaList, undefined)).toEqual(criteriaList);
      expect(filterCriteriaByCourse(criteriaList, '')).toEqual(criteriaList);
      expect(filterCriteriaByCourse([], '3º')).toEqual([]);
    });

    it('officialRaCode debería devolver el número oficial del RA sin prefijo de módulo', () => {
      expect(officialRaCode('RA5')).toBe('RA5');
      expect(officialRaCode('3160_RA2')).toBe('RA2');
      expect(officialRaCode(undefined)).toBe('');
    });

    it('findSelectedRa debería preferir el RA del nivel del proyecto cuando la descripción se repite', () => {
      const fpb = { id: 'RA4', description_es: 'Texto repetido' };
      const cfgm = { id: 'RA2', tipoNivel: 'CFGM_ESTETICA', description_es: 'Texto repetido' };
      expect(findSelectedRa([fpb, cfgm], 'Texto repetido', 'CFGM_ESTETICA')).toBe(cfgm);
      expect(findSelectedRa([cfgm, fpb], 'Texto repetido', 'FP_BASICA')).toBe(fpb);
      expect(findSelectedRa([cfgm], 'Texto repetido', 'FP_BASICA')).toBe(cfgm);
      expect(findSelectedRa([cfgm], 'Otro texto', 'CFGM_ESTETICA')).toBeUndefined();
    });

    it('findSelectedRa debería preferir el ámbito del curso cuando I y II comparten la competencia', () => {
      const ambitoI = { id: 'CE1', moduleCode: '3161', tipoNivel: 'FP_BASICA', description_es: 'Competencia común' };
      const ambitoII = { id: 'CE1', moduleCode: '3162', tipoNivel: 'FP_BASICA', description_es: 'Competencia común' };
      expect(findSelectedRa([ambitoI, ambitoII], 'Competencia común', 'FP_BASICA', '2º')).toBe(ambitoII);
      expect(findSelectedRa([ambitoII, ambitoI], 'Competencia común', 'FP_BASICA', '1º')).toBe(ambitoI);
      expect(findSelectedRa([ambitoII, ambitoI], 'Competencia común', 'FP_BASICA')).toBe(ambitoII);
      expect(findSelectedRa([ambitoII, ambitoI], 'Competencia común', 'NIVEL_DESCONOCIDO', '1º')).toBe(ambitoII);
    });

    it('describeRaForPrompt debería nombrar como competencia específica las unidades de los ámbitos', () => {
      const ce = { id: 'CE4', moduleCode: '3163', module_es: 'Ciencias Aplicadas I', module_ca: 'Ciències Aplicades I' };
      expect(describeRaForPrompt(ce, 'Analizar los efectos', 'catalan')).toBe(
        '- Módulo/Asignatura: 3163 Ciències Aplicades I\n  Competencia específica CE4 (numeración oficial, no la cambies): Analizar los efectos',
      );
    });

    it('describeRaForPrompt debería incluir el código del módulo y el número oficial del RA', () => {
      const ra = { id: 'RA5', moduleCode: '0843', module: 'Mòdul', module_es: 'Módulo', module_ca: 'Mòdul' };
      expect(describeRaForPrompt(ra, 'Descripción del RA')).toBe(
        '- Módulo/Asignatura: 0843 Módulo\n  Resultado de Aprendizaje RA5 (numeración oficial, no la cambies): Descripción del RA',
      );
      expect(describeRaForPrompt({ ...ra, moduleCode: undefined }, 'Desc', 'catalan')).toContain('Asignatura: Mòdul\n');
    });

    it('POST /api/projects/generate - Debería aplicar el curso 3º y excluir criterios de 4º en Diversificación Curricular', async () => {
      const { token } = await createTestUser('teacher', 'teacher_course3@test.com');
      
      // Creamos una CE de prueba con criterios para 3º y 4º
      await CE.create({
        area: 'Ámbito Científico y Tecnológico',
        subject: 'Biología y Geología',
        ce_id: 'CE.TEST.1',
        description_es: 'Competencia científica de prueba',
        criterios_es: [
          { criterio_id: '3º ESO - 1.1', description: 'Criterio exclusivo de 3º ESO' },
          { criterio_id: '4º ESO - 1.1', description: 'Criterio exclusivo de 4º ESO' }
        ]
      });

      const res = await request(app)
        .post('/api/projects/generate')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Proyecto PDC 3º ESO',
          modules: ['Ámbito Científico y Tecnológico'],
          selectedRas: ['Competencia científica de prueba'],
          methodology: 'ABP',
          tipoNivel: 'DIVERSIFICACION_CURRICULAR',
          courseLevel: '3º'
        });

      expect(res.status).toBe(202);
      expect(res.body.project.courseLevel).toBe('3º');
      expect(res.body.project.tipoNivel).toBe('DIVERSIFICACION_CURRICULAR');
      
      // Verificamos que el prompt explicita 3º de ESO y prohíbe 4º
      expect(res.body.project.aiPrompt).toContain('3º de ESO (Diversificación Curricular / PDC)');
      expect(res.body.project.aiPrompt).toContain('INSTRUCCIÓN OBLIGATORIA DE CURSO Y NIVEL');
      expect(res.body.project.aiPrompt).toContain('NO utilices 4º de ESO bajo ningún concepto');
      
      // Verificamos que se incluye el criterio de 3º y NO el de 4º
      expect(res.body.project.aiPrompt).toContain('1.1: Criterio exclusivo de 3º ESO');
      expect(res.body.project.aiPrompt).not.toContain('1.1: Criterio exclusivo de 4º ESO');
      expect(res.body.project.aiPrompt).not.toContain('[object Object]');
    });

    it('POST /api/projects/generate - Debería aplicar el curso 4º y excluir criterios de 3º en Diversificación Curricular', async () => {
      const { token } = await createTestUser('teacher', 'teacher_course4@test.com');
      
      await CE.create({
        area: 'Ámbito Científico y Tecnológico',
        subject: 'Física y Química',
        ce_id: 'CE.TEST.2',
        description_es: 'Competencia física de prueba',
        criterios_es: [
          { criterio_id: '3º ESO - 2.1', description: 'Criterio exclusivo de 3º ESO para física' },
          { criterio_id: '4º ESO - 2.1', description: 'Criterio exclusivo de 4º ESO para física' }
        ]
      });

      const res = await request(app)
        .post('/api/projects/generate')
        .set('Authorization', `Bearer ${token}`)
        .send({
          title: 'Proyecto PDC 4º ESO',
          modules: ['Ámbito Científico y Tecnológico'],
          selectedRas: ['Competencia física de prueba'],
          methodology: 'ABP',
          tipoNivel: 'DIVERSIFICACION_CURRICULAR',
          courseLevel: '4º'
        });

      expect(res.status).toBe(202);
      expect(res.body.project.courseLevel).toBe('4º');
      expect(res.body.project.tipoNivel).toBe('DIVERSIFICACION_CURRICULAR');
      
      expect(res.body.project.aiPrompt).toContain('4º de ESO (Diversificación Curricular / PDC)');
      expect(res.body.project.aiPrompt).toContain('2.1: Criterio exclusivo de 4º ESO para física');
      expect(res.body.project.aiPrompt).not.toContain('2.1: Criterio exclusivo de 3º ESO para física');
    });
  });
});

describe('buildApprovedProjectsContext', () => {
  const parsePayload = (ctx: string) => JSON.parse(ctx.split('\n').pop() as string);

  it('devuelve cadena vacía si no hay proyectos publicados', async () => {
    await new Project({ title: 'SoloBorrador', status: 'borrador' }).save();
    const ctx = await buildApprovedProjectsContext({ tipoNivel: 'FP_BASICA' });
    expect(ctx).toBe('');
  });

  it('devuelve cadena vacía si no hay publicados del tipoNivel pedido (con curso)', async () => {
    await new Project({ title: 'Estetica', status: 'publicado', tipoNivel: 'CFGM_ESTETICA' }).save();
    const ctx = await buildApprovedProjectsContext({ tipoNivel: 'FP_BASICA', courseLevel: '1º' });
    expect(ctx).toBe('');
  });

  it('filtra por tipoNivel, ordena por más reciente y trunca el texto', async () => {
    const big = 'x'.repeat(APPROVED_PROJECT_TEXT_LIMIT + 500);
    await new Project({ title: 'Antiguo', status: 'publicado', tipoNivel: 'FP_BASICA', updatedAt: new Date('2024-01-01'), generatedContent: { rawText: big } }).save();
    await new Project({ title: 'Reciente', status: 'publicado', tipoNivel: 'FP_BASICA', updatedAt: new Date('2025-01-01'), generatedContent: { rawText: 'corto' } }).save();
    await new Project({ title: 'OtroNivel', status: 'publicado', tipoNivel: 'CFGM_ESTETICA', updatedAt: new Date('2025-06-01'), generatedContent: { rawText: 'no' } }).save();

    const ctx = await buildApprovedProjectsContext({ tipoNivel: 'FP_BASICA' });
    expect(ctx).toContain('PROYECTOS APROBADOS');
    const payload = parsePayload(ctx);
    expect(payload.map((p: any) => p.title)).toEqual(['Reciente', 'Antiguo']);
    expect(payload[1].text.length).toBe(APPROVED_PROJECT_TEXT_LIMIT);
    expect(payload.some((p: any) => p.title === 'OtroNivel')).toBe(false);
    expect(payload[0].tipoNivel).toBe('FP_BASICA');
  });

  it('prioriza la coincidencia exacta de curso', async () => {
    await new Project({ title: 'Curso1', status: 'publicado', tipoNivel: 'FP_BASICA', courseLevel: '1º', updatedAt: new Date('2025-01-01'), generatedContent: { rawText: 'a' } }).save();
    await new Project({ title: 'Curso2', status: 'publicado', tipoNivel: 'FP_BASICA', courseLevel: '2º', updatedAt: new Date('2025-02-01'), generatedContent: { rawText: 'b' } }).save();

    const ctx = await buildApprovedProjectsContext({ tipoNivel: 'FP_BASICA', courseLevel: '2º' });
    const payload = parsePayload(ctx);
    expect(payload.map((p: any) => p.title)).toEqual(['Curso2']);
    expect(payload[0].courseLevel).toBe('2º');
  });

  it('hace fallback al tipoNivel cuando no hay coincidencia de curso', async () => {
    await new Project({ title: 'SinCurso', status: 'publicado', tipoNivel: 'FP_BASICA', updatedAt: new Date('2025-01-01'), generatedContent: { rawText: 'a' } }).save();
    const ctx = await buildApprovedProjectsContext({ tipoNivel: 'FP_BASICA', courseLevel: '3º' });
    const payload = parsePayload(ctx);
    expect(payload.map((p: any) => p.title)).toEqual(['SinCurso']);
  });

  it('sin tipoNivel incluye publicados de cualquier nivel', async () => {
    await new Project({ title: 'Cualquiera', status: 'publicado', tipoNivel: 'CFGM_ESTETICA', generatedContent: { rawText: 'a' } }).save();
    const ctx = await buildApprovedProjectsContext({});
    expect(ctx).toContain('Cualquiera');
  });

  it(`limita a ${MAX_APPROVED_PROJECTS} proyectos publicados`, async () => {
    for (let i = 0; i < MAX_APPROVED_PROJECTS + 2; i++) {
      await new Project({ title: `P${i}`, status: 'publicado', tipoNivel: 'FP_BASICA', updatedAt: new Date(2025, 0, i + 1), generatedContent: { rawText: 't' } }).save();
    }
    const ctx = await buildApprovedProjectsContext({ tipoNivel: 'FP_BASICA' });
    const payload = parsePayload(ctx);
    expect(payload.length).toBe(MAX_APPROVED_PROJECTS);
  });

  it('soporta publicados sin generatedContent', async () => {
    await new Project({ title: 'SinContenido', status: 'publicado', tipoNivel: 'FP_BASICA' }).save();
    const ctx = await buildApprovedProjectsContext({ tipoNivel: 'FP_BASICA' });
    const payload = parsePayload(ctx);
    expect(payload[0].text).toBe('');
  });
});

describe('describeTargetCourse', () => {
  it('usa la denominación del ciclo en el idioma del proyecto', () => {
    expect(describeTargetCourse('CFGS_EDUCACION_INFANTIL', '2º', 'castellano')).toBe('2º de CFGS Educación Infantil');
    expect(describeTargetCourse('CFGS_EDUCACION_INFANTIL', '1º', 'catalan')).toBe('1º de CFGS Educació Infantil');
    expect(describeTargetCourse('CFGM_PELUQUERIA', '1º', 'catalan')).toBe('1º de CFGM Perruqueria i Cosmètica Capil·lar');
    expect(describeTargetCourse('CFGM_ESTETICA', '1º')).toBe('1º de CFGM Estética y Belleza');
  });

  it('mantiene las descripciones de ESO y FP Básica', () => {
    expect(describeTargetCourse('DIVERSIFICACION_CURRICULAR', '3º')).toBe('3º de ESO (Diversificación Curricular / PDC)');
    expect(describeTargetCourse('FP_BASICA', '1º', 'catalan')).toBe('1º de FP Básica (Formación Profesional Básica)');
  });
});
