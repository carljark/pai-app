# Tarea 286: tests del backend con Mongo en Docker

## Propósito

En el equipo de Castellón (Athlon II sin AVX, Arch Linux) los tests del backend no se podían ejecutar. `mongodb-memory-server` necesita allí MongoDB 4.4, y su `mongod` exige `libcrypto.so.1.1`, que Arch ya no distribuye. Hasta ahora esos tests solo se validaban en el CI. Esta tarea permite ejecutarlos en local contra un `mongo:4.4` en Docker, imagen que sí arranca en ese equipo.

## Arquitectura y flujo

- `backend/src/tests/testSetup.ts`:
  - si existe `MONGO_TEST_URI`, `connectDB` conecta a ese servidor con una base de datos aleatoria por archivo de tests (`pai_test_<8 hex>`), que `closeDB` borra;
  - si no existe, sigue usando `mongodb-memory-server`.
- `scripts/test-backend-docker.sh`:
  - arranca (o reutiliza) el contenedor desechable `pai_mongo_test` (`mongo:4.4`, `127.0.0.1:27019`, datos en `tmpfs`);
  - espera a que Mongo responda y ejecuta `npx vitest run` en `backend/` con `MONGO_TEST_URI` y los argumentos recibidos;
  - `--stop` elimina el contenedor.

## Archivos modificados

1. `backend/src/tests/testSetup.ts`: conexión opcional a un Mongo externo.
2. `scripts/test-backend-docker.sh` (nuevo).
3. `documentation/tests_backend_mongo_docker.md` (nuevo).
4. `CLAUDE.md`: referencia al script.

## Decisiones técnicas

- **Docker en vez de recompilar `openssl-1.1`:** no modifica el sistema y sirve para cualquier equipo donde el binario de `mongodb-memory-server` no arranque. La imagen oficial `mongo:4.4` trae sus propias librerías.
- **Contenedor propio en el puerto 27019 y en `tmpfs`:** no toca el Mongo de `docker compose` ni otros Mongo locales, como la copia diaria de producción. Tampoco deja datos en disco.
- **Una base por archivo de tests:** los tests ya son secuenciales (`fileParallelism: false`); el nombre aleatorio evita además restos de ejecuciones interrumpidas.
- **El CI no cambia:** no define `MONGO_TEST_URI` y sigue con `mongodb-memory-server` y su versión por defecto.
- **Contenedor persistente entre ejecuciones:** ahorra el arranque; se elimina con `--stop`.

## Verificación

- `cd backend && npm run typecheck`: 0 errores.
- `./scripts/test-backend-docker.sh --coverage` en el Athlon: 58 archivos y 684 tests en verde; cobertura del 99,06 % en sentencias y del 94,13 % en ramas, unos 4 min 40 s.
