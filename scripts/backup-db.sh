#!/bin/sh
# Back up the local Docker PostgreSQL database to ./backups/<database>-<timestamp>.dump
# (pg_dump custom format: compressed, restorable table by table).
# Usage: sh scripts/backup-db.sh            (stack must be running: docker compose up -d)
# Author: Ryan Naidji
set -eu
DB="${DB_NAME:-trimerge}"
DB_USER="${DB_USER:-trimerge}"
mkdir -p backups
FILE="backups/${DB}-$(date +%Y%m%d-%H%M%S).dump"
docker compose exec -T postgres pg_dump -U "$DB_USER" -d "$DB" --format=custom --no-owner > "$FILE"
echo "Backup written to $FILE ($(wc -c < "$FILE") bytes)"
