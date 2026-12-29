#!/bin/bash
# Respaldo diario: base de datos y archivos subidos. Conserva 14 días en /var/backups/colegio.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
destino=/var/backups/colegio
fecha=$(date +%F-%H%M)
mkdir -p "$destino"
dc() { docker compose -f docker-compose.prod.yml "$@"; }
dc exec -T postgres pg_dump -U cma_user -Fc ColegioMetodistaDB > "$destino/.base.tmp"
mv "$destino/.base.tmp" "$destino/base-$fecha.dump"
dc exec -T backend tar czf - -C storage app > "$destino/.archivos.tmp"
mv "$destino/.archivos.tmp" "$destino/archivos-$fecha.tar.gz"
find "$destino" -type f \( -name 'base-*' -o -name 'archivos-*' \) -mtime +14 -delete
