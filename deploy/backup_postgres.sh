#!/usr/bin/env bash
set -euo pipefail

# Automated compressed PostgreSQL backup for TradeForge VPS deployments
BACKUP_DIR="${BACKUP_DIR:-./deploy/backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
CONTAINER_NAME="${POSTGRES_CONTAINER:-tradeforge-postgres}"
DB_USER="${POSTGRES_USER:-tradeforge}"
DB_NAME="${POSTGRES_DB:-tradeforge}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"

mkdir -p "$BACKUP_DIR"
OUT_FILE="${BACKUP_DIR}/tradeforge_${DB_NAME}_${STAMP}.sql.gz"

echo "[TradeForge Backup] Dumping ${DB_NAME} from ${CONTAINER_NAME}..."
docker exec "$CONTAINER_NAME" pg_dump -U "$DB_USER" -d "$DB_NAME" --no-owner --no-acl | gzip > "$OUT_FILE"

echo "[TradeForge Backup] Wrote ${OUT_FILE} ($(du -h "$OUT_FILE" | cut -f1))"
find "$BACKUP_DIR" -type f -name "tradeforge_*.sql.gz" -mtime +"$RETENTION_DAYS" -delete
echo "[TradeForge Backup] Pruned backups older than ${RETENTION_DAYS} days."
