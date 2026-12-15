---
name: consultar-grafo
description: Consulta el grafo de código de Graphify (MCP, repositorio carljark/pai-app) ANTES de leer código a mano o de cambiar nada. Úsala al empezar cualquier tarea sobre el código de Plappin (implementar, corregir, refactorizar, planificar, revisar o responder cómo funciona algo) y antes de hacer commit, para saber qué tests ejecutar.
---

# Consultar el grafo de Graphify antes de cada tarea

Argumento opcional: lo que se va a hacer ($ARGUMENTS). Si falta, dedúcelo de la petición del usuario.

El repositorio está indexado en el servicio Graphify (herramientas `mcp__claude_ai_Graphify__*`, `repository_id: "carljark/pai-app"`). El grafo se reconstruye con cada push a `main`. Se consulta **antes** de abrir archivos con Read o grep, y estos se usan después para confirmar y para lo que el grafo no ve.

Las herramientas de Graphify son diferidas: cárgalas todas de una vez con ToolSearch, por ejemplo `select:mcp__claude_ai_Graphify__graph_stats,mcp__claude_ai_Graphify__query_graph,mcp__claude_ai_Graphify__graphify_find,mcp__claude_ai_Graphify__graphify_callers,mcp__claude_ai_Graphify__graphify_impact,mcp__claude_ai_Graphify__graphify_tests_for,mcp__claude_ai_Graphify__graphify_file_neighbors`.

## 1. Frescura

1. `graph_stats` devuelve el `commitSha` del grafo; compáralo con `git rev-parse HEAD`.
2. Si coinciden, el grafo describe el código actual.
3. Si no coinciden, lista los archivos cambiados desde ese commit (`git diff --name-only <commitSha>` más `git status --short`). Para esos archivos el grafo está desfasado: léelos directamente.

## 2. Consultas según la tarea

| Necesito saber… | Herramienta |
|---|---|
| Cómo funciona algo o dónde vive un comportamiento | `query_graph` (pregunta en frases completas; `skeleton: true` para solo localizar) |
| Dónde se define un símbolo | `graphify_find` |
| Quién llama a una función o usa una clase | `graphify_callers` (si hay varias definiciones, pasa el id que propone) |
| Qué se puede romper al cambiar algo | `graphify_impact` (`include_risk: true` para priorizar por cobertura de tests) |
| Qué importa un archivo y quién lo importa | `graphify_file_neighbors` |
| Qué tests cubren un archivo o símbolo | `graphify_tests_for` |
| Si ya existe algo reutilizable | `graphify_patterns` (si está disponible) |

En una tarea con cambios, como mínimo:

1. Usa `query_graph` con la pregunta de la tarea y las rutas que se prevé tocar (`paths`).
2. Usa `graphify_impact` o `graphify_callers` sobre cada función, modelo o middleware que se vaya a modificar.

## 3. Límites conocidos: confirma con grep

- **Un resultado vacío no prueba nada.** La herramienta lo avisa en `coverage`: las llamadas que no resuelve estáticamente no dejan arista.
- **Modelos de Mongoose.** El grafo no resuelve `new Modelo(...)`, `Modelo.create`, `Modelo.find`…, así que los escritores y lectores de una colección se buscan con grep.
- **Rutas y middlewares de Express.** Las rutas aparecen como nodos (`POST /api/...`), pero el orden de `app.use` no se ve en el grafo: compruébalo en `server.ts`.
- **Documentación.** Con el plan gratuito, de los documentos solo se indexa `README.md`. Para `documentation/`, `planes/`, `tareas/` y `AGENTS.md`, léelos directamente.
- **Tests.** `graphify_tests_for` solo sigue uno o dos saltos de llamada. Si no encuentra el archivo (`unresolved test target`), busca con grep el nombre del controlador o de la función en `backend/src/tests/` y en los `*.spec.ts`.

## 4. Antes del commit

1. Pasa `graphify_tests_for` (y grep como respaldo) sobre cada archivo modificado.
2. Ejecuta primero esos tests y después las suites completas (AGENTS.md §1). Algunos tests solo funcionan en el CI, como los de backend con Mongo en este equipo; repásalos a mano para no descubrir los fallos al integrar.

## 5. Al responder

Si la respuesta se basa en el grafo, di de qué commit es. Si algo se ha confirmado con grep porque el grafo no lo veía, dilo también.
