# Tarea 279: Skill para consultar el grafo de Graphify antes de cada tarea

## Propósito

Que el agente consulte siempre el grafo de código de Graphify antes de leer el código a mano. Ese grafo está indexado en el servicio MCP y se reconstruye con cada push a `main`. En la tarea 278 no se consultó, y por eso un test afectado (`coverage-branches.test.ts`, que cubre `files.controller.ts`) solo se descubrió al fallar en el CI. El grafo lo habría señalado con `graphify_tests_for`.

## Arquitectura y flujo

- **Skill nueva `consultar-grafo`.** Define los pasos y los límites conocidos:
  - comprobar la frescura (el commit del grafo frente a `HEAD`);
  - elegir la consulta según la necesidad (`query_graph`, `graphify_find`, `graphify_callers`, `graphify_impact`, `graphify_file_neighbors`, `graphify_tests_for`);
  - confirmar con grep lo que el grafo no ve: las llamadas a modelos de Mongoose y el orden de `app.use`; además, con el plan gratuito, de los documentos solo se indexa `README.md`;
  - localizar los tests afectados antes del commit.
- **`CLAUDE.md`.** Una sección nueva obliga a seguir la skill antes de cualquier tarea sobre el código. Así no depende de que la descripción de la skill la active sola.

## Archivos modificados

1. `.claude/skills/consultar-grafo/SKILL.md`: skill nueva.
2. `CLAUDE.md`: sección «Grafo de código (Graphify)».

## Decisiones técnicas

- **Regla en `CLAUDE.md` y no en `AGENTS.md`.** El grafo se consulta mediante el conector MCP de Claude, que otros agentes (Antigravity, Gemini) no tienen.
- **Grafo remoto en lugar de `graphify-out/` local.** El remoto ya está al día con cada push y no cuesta tokens. Por ahora no se genera la versión local con la CLI `graphify`.
- **Límites comprobados en las primeras consultas:**
  - `graphify_callers` sobre el modelo `ActivityLog` devolvió 0 llamadas, cuando grep encuentra 36 escrituras en 23 archivos;
  - `graphify_tests_for` no resolvió `api-token.controller.ts`.

  Por eso la skill obliga a confirmar con grep.

## Verificación

- Comprobación de la tarea 278 con el grafo (commit `8a40338`, el mismo que `HEAD`):
  - **Escrituras de `ActivityLog` fuera de una petición.** Solo hay dos, en `queue.service.ts`, y las dos llevan siempre `userId: project.userId`. El hook `pre('save')` no les copia el `requestId` de la petición de otro usuario.
  - **Parsers de cuerpo.** Solo están `express.json` en `server.ts` y los dos multer de `upload.middleware.ts`, todos envueltos con `keepRequestContext`.
  - **Tests de `files.controller.ts`.** El grafo señala `coverage-branches.test.ts`, el que falló en el CI.
- Solo cambian documentación e instrucciones: no hay código que probar. El CI se sigue en el push a `main`.

## Desviaciones respecto al plan

No hay plan: es un cambio pequeño hecho directamente en `main`.
