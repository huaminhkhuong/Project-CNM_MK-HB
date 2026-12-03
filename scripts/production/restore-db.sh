#!/usr/bin/env sh
set -eu

if [ $# -ne 1 ]; then
  echo "Usage: scripts/production/restore-db.sh <backup.sql>"
  exit 1
fi

if [ -f ".env" ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
fi

DB_NAME="${DB_NAME:-cnm_mk_hb}"
DB_USER="${DB_USER:-root}"
DB_PASSWORD="${DB_PASSWORD:?DB_PASSWORD must be set in .env}"

docker exec -i cnm_mysql_prod sh -c 'mysql -u"$1" -p"$2" "$3"' _ "$DB_USER" "$DB_PASSWORD" "$DB_NAME" < "$1"
echo "Database restored from: $1"
