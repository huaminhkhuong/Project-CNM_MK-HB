#!/usr/bin/env sh
set -eu

if [ -f ".env" ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
fi

BACKUP_DIR="${BACKUP_DIR:-backups}"
DB_NAME="${DB_NAME:-cnm_mk_hb}"
DB_USER="${DB_USER:-root}"
DB_PASSWORD="${DB_PASSWORD:?DB_PASSWORD must be set in .env}"
STAMP="$(date +%Y%m%d-%H%M%S)"

mkdir -p "$BACKUP_DIR"
docker exec cnm_mysql_prod sh -c 'mysqldump --single-transaction -u"$1" -p"$2" "$3"' _ "$DB_USER" "$DB_PASSWORD" "$DB_NAME" > "$BACKUP_DIR/${DB_NAME}-${STAMP}.sql"
echo "Backup created: $BACKUP_DIR/${DB_NAME}-${STAMP}.sql"
