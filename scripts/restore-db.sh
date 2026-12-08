#!/usr/bin/env bash
set -euo pipefail
ARCHIVE="${1:?Usage: ./scripts/restore-db.sh <backup.sql.gz>}"
gunzip -c "$ARCHIVE" | PGPASSWORD="${SQL_PASSWORD:?Set SQL_PASSWORD}" psql \
  -h "${SQL_HOST:-127.0.0.1}" \
  -U "${SQL_USER:-cafe_admin}" \
  -d "${SQL_DB_NAME:-cafe_erp}"
echo "Restore complete from $ARCHIVE"
