#!/usr/bin/env bash
set -euo pipefail
BACKUP_DIR="${1:-./backups}"
mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="$BACKUP_DIR/cafe-erp-$STAMP.sql.gz"
PGPASSWORD="${SQL_PASSWORD:?Set SQL_PASSWORD}" pg_dump \
  -h "${SQL_HOST:-127.0.0.1}" \
  -U "${SQL_USER:-cafe_admin}" \
  -d "${SQL_DB_NAME:-cafe_erp}" \
  --no-owner --no-acl | gzip > "$OUT"
echo "Backup written to $OUT"
