#!/usr/bin/env bash
# Instala (o desinstala) la copia diaria de la base de datos de producción en este equipo.
#
# Crea un temporizador de systemd del usuario que ejecuta scripts/backup-prod-db.sh una vez al día.
# Con Persistent=true, si el equipo estaba apagado a esa hora, la copia se hace al encenderlo.
# Las copias quedan en ./backups/ (las últimas 30) y en el EC2 (las últimas 10).
#
# Uso:  ./scripts/instalar-copia-diaria.sh            → instala y activa
#       ./scripts/instalar-copia-diaria.sh --quitar   → desactiva y borra el temporizador
# Registro:  journalctl --user -u plappin-copia-diaria
# Estado:    systemctl --user list-timers plappin-copia-diaria.timer
set -euo pipefail

NOMBRE="plappin-copia-diaria"
REPO="$(cd "$(dirname "$0")/.." && pwd)"
UNIDADES="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"

if [[ "${1:-}" == "--quitar" ]]; then
  systemctl --user disable --now "$NOMBRE.timer" 2>/dev/null || true
  rm -f "$UNIDADES/$NOMBRE.service" "$UNIDADES/$NOMBRE.timer"
  systemctl --user daemon-reload
  echo "🗑️  Copia diaria desinstalada."
  exit 0
fi

mkdir -p "$UNIDADES"

cat > "$UNIDADES/$NOMBRE.service" <<EOF
[Unit]
Description=Copia de seguridad de la base de datos de producción de Plappin
# El repositorio puede estar en un disco que se monta tarde
RequiresMountsFor=$REPO
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
WorkingDirectory=$REPO
ExecStart=$REPO/scripts/backup-prod-db.sh
EOF

cat > "$UNIDADES/$NOMBRE.timer" <<EOF
[Unit]
Description=Copia diaria de la base de datos de producción de Plappin

[Timer]
OnCalendar=*-*-* 14:00:00
Persistent=true
RandomizedDelaySec=15min

[Install]
WantedBy=timers.target
EOF

systemctl --user daemon-reload
systemctl --user enable --now "$NOMBRE.timer"
echo "✅ Copia diaria instalada en $UNIDADES ($NOMBRE.timer)."
systemctl --user list-timers "$NOMBRE.timer" --no-pager
