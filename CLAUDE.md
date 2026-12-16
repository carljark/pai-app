# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Notas adicionales para Claude Code

- `.agents/rules/` duplica AGENTS.md (con nombres de herramientas de Antigravity). Si hay conflicto, manda AGENTS.md.
- Cada tarea termina con tests completos en verde, commit, push, CI en verde e integración en `main`. Esa integración despliega sola en el EC2 mediante GitHub Actions; hay que seguir el workflow con `gh run watch` (AGENTS.md §1). Acceso: `ssh -i ~/UJI/co2univ/co2univ-key.pem ubuntu@51.92.83.118`; procedimiento en `documentation/despliegue_produccion.md`. El hook `.claude/hooks/guard-bash.sh` solo bloquea operaciones git destructivas.
- La documentación (`documentation/`, `planes/`, `tareas/`) se escribe en Markdown, que es la fuente. Para leerla o compartirla, `npm run docs:html -- <archivo.md>` genera en `html/` (fuera de git) un HTML de un solo archivo, sin JavaScript ni recursos externos. Ver `documentation/documentacion_html.md`.
- Documentación, tareas y comentarios se redactan en castellano. Plan, rama `feature/NNN_*` y registro en `tareas/` de una misma tarea comparten el mismo número (AGENTS.md §1.1); calcúlalo en orden numérico, no alfabético: hay números de 2 y 3 dígitos.

## Grafo de código (Graphify)

- **Antes de cualquier tarea sobre el código**, y antes de leerlo a mano, sigue la skill `consultar-grafo` (`.claude/skills/consultar-grafo/SKILL.md`): consulta el grafo de Graphify (`carljark/pai-app`), comprueba que su commit coincide con `HEAD` y confirma con grep lo que el grafo no resuelve. Antes del commit, úsalo para localizar los tests afectados.

## Estructura y comandos

- Dos paquetes npm independientes (sin workspaces): `backend/` y `frontend/`, cada uno con su `package-lock.json`. Node 22 (`.nvmrc`). El `package.json` raíz solo sirve a scripts sueltos.
- **backend/**: Express 5 + Mongoose, ESM, ejecutado con `tsx` (sin paso de build). tsconfig estricto con `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` y `verbatimModuleSyntax` (usa `import type`).
  - Tests: Vitest + supertest + `mongodb-memory-server` en `backend/src/tests/*.test.ts`, secuenciales. Umbral 90 % en todas las métricas.
  - Si el binario de `mongodb-memory-server` no arranca (equipo sin AVX o sin `libcrypto.so.1.1`), `./scripts/test-backend-docker.sh [args de vitest]` ejecuta los tests contra un `mongo:4.4` desechable en Docker (`MONGO_TEST_URI`). Ver `documentation/tests_backend_mongo_docker.md`.
- **frontend/**: Angular standalone zoneless, Vitest vía `@angular/build:unit-test`; specs `*.spec.ts` junto al código.
  - `npm test` además ejecuta `check-coverage.js` (90 % global **y por archivo**; en `.html` 80 % de funciones) y `check-zoneless.js`.
  - Prettier (`frontend/.prettierrc`) se aplica automáticamente tras cada edición mediante un hook.
  - ESLint (angular-eslint) está a 0 hallazgos y `npm test` lo ejecuta primero (bloqueante). Tras editar, pasa `cd frontend && npx eslint <archivos tocados>`; lint y typecheck (`npx ngc -p tsconfig.app.json --noEmit`, `npx tsc -p tsconfig.spec.json --noEmit`) no cuentan como test/build.
  - En specs se permiten `any` y funciones vacías; para objetos parciales usa helpers como `const asProject = (p: object) => p as Project;`.
  - `npm install` necesita `--legacy-peer-deps` (conflicto de peer `katex` con ngx-markdown).
- El backend no tiene linter: usa TypeScript 7 y typescript-eslint aún no lo soporta. Typecheck con `cd backend && npm run typecheck` (debe quedar a 0 errores; cubre `src/` salvo `migrations/legacy/`).
- Docker dev: `docker compose up -d --build` (Mongo en el host en **27018**, backend 3000, frontend 4200). El proxy de Angular apunta a `http://backend:3000`, que solo resuelve dentro de Docker.
- Variables en `.env` (gitignored): `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`; compose añade `MONGO_URI` y `PORT`.

## Migraciones

- Las migraciones nuevas van en `backend/src/migrations/NN_*.ts` (exportan `up()`), con el siguiente número de dos dígitos. Las registra `runner.ts` en la colección `migrations` **sin** `.ts`.
- `backend/src/migrations/legacy/` contiene las antiguas de `backend/migrations/`, registradas **con** `.ts`. Está congelada: no añadas ni renombres archivos ahí, o se reejecutarían.
- Un único runner las aplica (primero legacy) en `predev`/`prestart` (`npm run migrate`) y de nuevo al arrancar el servidor. Detalles: `documentation/migraciones_backend.md`.

## Solicitudes de centros

- Los docentes piden centros y ciclos desde la aplicación; la skill `procesar-solicitudes` lee las pendientes con `./scripts/solicitudes-pendientes.sh` (solo lectura, por SSH) e incorpora los ciclos que elija el usuario con `agregar-ciclo-educativo`. Detalles: `documentation/solicitudes_de_centros.md`.

## IA

- `backend/src/data/ai-models.ts` es el catálogo único de modelos; el frontend lo obtiene de `GET /api/ai/models`. No hardcodees nombres de modelos en el frontend.
- `backend/knowledge_base.md` se inyecta como contexto en todos los prompts.
