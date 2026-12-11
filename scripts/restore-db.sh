#!/bin/sh
# Restore a backup made by backup-db.sh into the local Docker PostgreSQL.
# Existing tables are DROPPED and replaced by the backup (--clean).
# Usage: sh scripts/restore-db.sh backups/<file>.dump
# Author: Ryan Naidji
set -eu
FILE="${1:?Usage: restore-db.sh <backup file>}"
DB="${DB_NAME:-trimerge}"
DB_USER="${DB_USER:-trimerge}"
[ -f "$FILE" ] || { echo "File not found: $FILE"; exit 1; }
docker compose exec -T postgres pg_restore -U "$DB_USER" -d "$DB" --clean --if-exists --no-owner --single-transaction < "$FILE"
echo "Restored $FILE into $DB"
