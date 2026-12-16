#!/usr/bin/env bash
# Copia de seguridad de la base de datos de producción (EC2) con mongodump.
#
# - Genera en el EC2 ~/backups/pai/pai_db_<fecha>.archive.gz (solo lectura: no modifica la base).
# - Conserva en el EC2 las últimas $PAI_BACKUP_KEEP copias (10 por defecto).
# - Descarga la copia a ./backups/ (carpeta ignorada por git) y conserva ahí las últimas
#   $PAI_BACKUP_KEEP_LOCAL (30 por defecto).
#
# Uso:  ./scripts/backup-prod-db.sh
# Copia diaria automática: ./scripts/instalar-copia-diaria.sh (temporizador de systemd del usuario).
# Variables opcionales: PAI_SSH_KEY, PAI_SSH_HOST, PAI_BACKUP_KEEP, PAI_BACKUP_KEEP_LOCAL
set -euo pipefail

SSH_KEY="${PAI_SSH_KEY:-$HOME/UJI/co2univ/co2univ-key.pem}"
SSH_HOST="${PAI_SSH_HOST:-ubuntu@51.92.83.118}"
KEEP="${PAI_BACKUP_KEEP:-10}"
KEEP_LOCAL="${PAI_BACKUP_KEEP_LOCAL:-30}"
LOCAL_DIR="$(cd "$(dirname "$0")/.." && pwd)/backups"
# BatchMode: sin preguntas interactivas, para que el temporizador falle en vez de quedarse esperando
SSH_OPTS=(-i "$SSH_KEY" -o ConnectTimeout=15 -o BatchMode=yes)

# La parte remota es scripts/remote-backup.sh (la misma que usa el despliegue con GitHub Actions).
# Se envía la copia local por la entrada estándar, así que no depende de la versión desplegada en el EC2.
remote_file=$(ssh "${SSH_OPTS[@]}" "$SSH_HOST" "KEEP=$KEEP bash -s" \
  < "$(dirname "$0")/remote-backup.sh")

mkdir -p "$LOCAL_DIR"
scp "${SSH_OPTS[@]}" -q "$SSH_HOST:$remote_file" "$LOCAL_DIR/"
local_file="$LOCAL_DIR/$(basename "$remote_file")"
gzip -t "$local_file"

# Rotación local: borra las copias más antiguas por encima de KEEP_LOCAL
ls -1t "$LOCAL_DIR"/pai_db_*.archive.gz | tail -n +"$((KEEP_LOCAL + 1))" | xargs -r rm -f

echo "✅ Copia en el EC2: $remote_file"
echo "✅ Copia local:     $local_file ($(du -h "$local_file" | cut -f1))"
echo "   Copias locales:  $(ls -1 "$LOCAL_DIR"/pai_db_*.archive.gz | wc -l) (máximo $KEEP_LOCAL)"
