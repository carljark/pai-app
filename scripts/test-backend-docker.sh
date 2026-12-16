#!/usr/bin/env bash
# Ejecuta los tests del backend contra un Mongo en Docker, en vez de mongodb-memory-server.
#
# Para equipos donde el binario de mongodb-memory-server no arranca (CPU sin AVX, o sin
# libcrypto.so.1.1 como en Arch). El contenedor (pai_mongo_test) es desechable: guarda los datos
# en memoria (tmpfs), escucha solo en 127.0.0.1 y no toca ninguna otra base local.
#
# Uso:  ./scripts/test-backend-docker.sh [argumentos de vitest]
#       ./scripts/test-backend-docker.sh                     # suite completa
#       ./scripts/test-backend-docker.sh --coverage          # con cobertura
#       ./scripts/test-backend-docker.sh src/tests/last-view.test.ts
#       ./scripts/test-backend-docker.sh --stop              # para y borra el contenedor
#
# Variables: MONGO_TEST_IMAGE (mongo:4.4), MONGO_TEST_PORT (27019).
set -euo pipefail

container=pai_mongo_test
image="${MONGO_TEST_IMAGE:-mongo:4.4}"
port="${MONGO_TEST_PORT:-27019}"
backend_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/../backend" && pwd)"

if [[ "${1:-}" == "--stop" ]]; then
  docker rm -f "$container" >/dev/null 2>&1 || true
  echo "Contenedor $container eliminado."
  exit 0
fi

if ! docker info >/dev/null 2>&1; then
  echo "Docker no responde. Arráncalo (p. ej. 'rdctl start' o 'systemctl start docker')." >&2
  exit 1
fi

if [[ "$(docker inspect -f '{{.State.Running}}' "$container" 2>/dev/null)" != "true" ]]; then
  docker rm -f "$container" >/dev/null 2>&1 || true
  docker run -d --name "$container" -p "127.0.0.1:$port:27017" --tmpfs /data/db "$image" >/dev/null
  echo "Arrancado $container ($image) en 127.0.0.1:$port."
fi

# mongo:4.4 trae el shell 'mongo'; las imágenes nuevas, 'mongosh'
for _ in $(seq 1 30); do
  if docker exec "$container" sh -c 'mongosh --quiet --eval 1 2>/dev/null || mongo --quiet --eval 1' >/dev/null 2>&1; then
    cd "$backend_dir"
    MONGO_TEST_URI="mongodb://127.0.0.1:$port" exec npx vitest run "$@"
  fi
  sleep 1
done
echo "Mongo no respondió en $container tras 30 s. Revisa 'docker logs $container'." >&2
exit 1
