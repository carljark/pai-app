# Tests del backend contra Mongo en Docker

Por defecto, los tests del backend (`npm test`, `npm run test:cov`) arrancan un Mongo con `mongodb-memory-server`, que descarga un binario de `mongod`. En algunos equipos ese binario no arranca:

- **CPU sin AVX** (p. ej. Athlon II): solo sirve MongoDB 4.4.
- **Distribuciones sin `libcrypto.so.1.1`** (Arch desde diciembre de 2026): el `mongod` 4.4 que descarga `mongodb-memory-server` la necesita.

En esos equipos se usa un Mongo en Docker.

## Uso

```bash
./scripts/test-backend-docker.sh                              # suite completa
./scripts/test-backend-docker.sh --coverage                   # con cobertura (como el CI)
./scripts/test-backend-docker.sh src/tests/last-view.test.ts  # un archivo
./scripts/test-backend-docker.sh --stop                       # para y borra el contenedor
```

Los argumentos se pasan tal cual a `vitest run`.

## Cómo funciona

- El script arranca, si no está ya en marcha, el contenedor **`pai_mongo_test`** con `mongo:4.4`:
  - escucha solo en `127.0.0.1:27019`;
  - guarda los datos en `tmpfs`, así que no deja nada en disco;
  - espera a que responda y ejecuta Vitest con `MONGO_TEST_URI=mongodb://127.0.0.1:27019`.
- Cambian la imagen y el puerto las variables `MONGO_TEST_IMAGE` y `MONGO_TEST_PORT`.
- `backend/src/tests/testSetup.ts`:
  - con `MONGO_TEST_URI`, conecta a ese servidor y cada archivo de tests usa una base propia (`pai_test_<aleatorio>`), que `closeDB` borra al terminar;
  - sin la variable, se comporta como siempre (`mongodb-memory-server`). El CI no la define.
- El contenedor queda en marcha entre ejecuciones para no pagar el arranque cada vez. Se elimina con `--stop`.

## Precauciones

- No apuntes `MONGO_TEST_URI` a una base con datos reales: aunque cada archivo usa una base propia, los tests escriben y borran datos.
- El contenedor de tests es independiente del Mongo de `docker compose` (`pai_db`, puerto 27018) y de cualquier otro Mongo local.
- En este equipo, la suite completa con cobertura tarda unos 5 minutos.
