# Tarea 281: Copia diaria de la base de datos de producción en local

## Propósito

Todas las copias de seguridad estaban en el mismo disco del EC2 que la base de datos: si se perdía la instancia, se perdían también las copias. Además, se hacía una copia por despliegue, así que tres despliegues en una noche gastaban tres de las diez. El usuario decidió descargar las copias periódicamente con el script que ya existía, `scripts/backup-prod-db.sh`, en lugar de cambiar la retención del EC2.

## Arquitectura y flujo

- **Temporizador.** `scripts/instalar-copia-diaria.sh` crea un temporizador de systemd del usuario (`plappin-copia-diaria.timer`), que se ejecuta cada día a las 14:00 con un margen aleatorio de 15 minutos. Con `Persistent=true`, si el equipo estaba apagado, la copia se hace al encenderlo.
- **Servicio.** El servicio `plappin-copia-diaria.service` es `oneshot` y lanza `scripts/backup-prod-db.sh`:
  1. hace el `mongodump` en el EC2 mediante `remote-backup.sh`;
  2. descarga la copia a `backups/`;
  3. comprueba que el archivo es válido con `gzip -t`;
  4. borra las copias locales más antiguas por encima de 30.
- **Arranque.** El servicio depende del montaje del disco del repositorio (`RequiresMountsFor`) y de la red.

## Archivos modificados

1. `scripts/backup-prod-db.sh`:
   - rotación local (`PAI_BACKUP_KEEP_LOCAL`, 30 por defecto);
   - `BatchMode=yes` en `ssh`/`scp`, para fallar sin quedarse esperando si nadie puede responder;
   - número de copias locales en la salida.
2. `scripts/instalar-copia-diaria.sh` (nuevo): instala o quita (`--quitar`) el temporizador, con la ruta real del repositorio.
3. `documentation/despliegue_produccion.md`: apartado «Copia diaria automática».

## Decisiones técnicas

- **systemd y no cron.** Con `Persistent=true` recupera las copias perdidas si el equipo estaba apagado, y el registro queda en `journalctl`. El usuario tiene *linger* activado, así que funciona sin sesión iniciada.
- **Una vez al día.** Por la tarde es más probable que el equipo esté encendido, y los 15 minutos aleatorios evitan coincidir siempre con otras tareas.
- **30 copias locales**, unos 420 MB con el tamaño actual de 14 MB por copia: cubren un mes.
- **Rotación del EC2 sin cambios (10 copias).** Las copias diarias entran en esa misma rotación, así que en épocas sin despliegues las copias del EC2 abarcan más días.
- **El instalador genera las unidades.** Las escribe en `~/.config/systemd/user` con la ruta absoluta del repositorio, en vez de versionar unidades con rutas fijas.

## Verificación

- `bash -n` sobre los scripts.
- Instalación en el equipo del usuario. `systemctl --user list-timers` muestra la próxima ejecución el 16-12-2026 a las 14:01.
- Ejecución real con `systemctl --user start plappin-copia-diaria.service`:
  - copia creada en el EC2 (`pai_db_20261216_000621.archive.gz`);
  - copia descargada en `backups/` (14 MB, `gzip -t` correcto);
  - el servicio terminó sin errores (registro en `journalctl`).
- No se ha probado a restaurar esta copia en local.
- No cambia la aplicación: ni backend, ni frontend, ni tests.
