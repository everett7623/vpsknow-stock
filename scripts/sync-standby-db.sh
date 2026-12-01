#!/bin/sh
# Pull latest Postgres dump from primary onto this standby host.
# Intended cron on standby only. Does NOT start worker/bot.
# Required env: PRIMARY_HOST (never hardcode production IPs in version control).
set -eu
umask 077

PATH_APP="${PATH_APP:-/opt/vpsknow/vpsknow-stock}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.production.yml}"
: "${PRIMARY_HOST:?PRIMARY_HOST is required (set in /root/.vpsknow/standby.env or cron env)}"
SSH_USER="${SSH_USER:-root}"
SSH_KEY="${SSH_KEY:-/root/.ssh/vpsknow_standby_sync}"
LOG_FILE="${LOG_FILE:-/var/log/vpsknow-standby-sync.log}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"

cd "$PATH_APP"
if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  . ./.env
  set +a
fi

PG_USER="${POSTGRES_USER:-vpsknow}"
PG_DB="${POSTGRES_DB:-vpsknow_stock}"

{
  echo "==== $(date -u +%Y-%m-%dT%H:%M:%SZ) sync start ===="
  test -f "$SSH_KEY"
  DUMP="$(ssh -i "$SSH_KEY" -o BatchMode=yes -o StrictHostKeyChecking=accept-new \
    "${SSH_USER}@${PRIMARY_HOST}" "cd ${PATH_APP} && COMPOSE_FILE=${COMPOSE_FILE} ./scripts/backup-postgres.sh >/dev/null && ls -1t backups/postgres-*.dump | head -n 1")"
  echo "remote_dump=${DUMP}"
  mkdir -p backups
  chmod 700 backups
  scp -i "$SSH_KEY" -o BatchMode=yes -o StrictHostKeyChecking=accept-new \
    "${SSH_USER}@${PRIMARY_HOST}:${DUMP}" "${SSH_USER}@${PRIMARY_HOST}:${DUMP}.sha256" backups/
  LOCAL_DUMP="backups/$(basename "$DUMP")"
  (cd backups && sha256sum -c "$(basename "$DUMP").sha256")

  docker compose -f "$COMPOSE_FILE" up -d postgres redis
  ready=0
  for _ in $(seq 1 60); do
    if docker compose -f "$COMPOSE_FILE" exec -T postgres pg_isready -U "$PG_USER" -d "$PG_DB" >/dev/null 2>&1; then
      ready=1
      break
    fi
    sleep 2
  done
  if [ "$ready" -ne 1 ]; then
    echo "ERROR: standby postgres did not become ready" >&2
    exit 1
  fi

  docker compose -f "$COMPOSE_FILE" exec -T postgres pg_restore \
    -U "$PG_USER" -d "$PG_DB" --clean --if-exists --no-owner --no-privileges --exit-on-error \
    < "$LOCAL_DUMP"
  docker compose -f "$COMPOSE_FILE" exec -T postgres psql -U "$PG_USER" -d "$PG_DB" \
    -c 'SELECT count(*) AS products FROM products;'

  # Prune old dumps on standby to prevent disk exhaustion.
  find backups -type f \( -name 'postgres-*.dump' -o -name 'postgres-*.dump.sha256' \) \
    -mtime "+${RETENTION_DAYS}" -delete

  # Keep app/telegram services down on standby.
  docker compose -f "$COMPOSE_FILE" stop web worker bot caddy migrate >/dev/null 2>&1 || true
  if docker ps --format '{{.Names}}' | grep -Eq 'worker|bot'; then
    echo "ERROR: worker/bot unexpectedly running on standby" >&2
    exit 2
  fi
  echo "==== sync ok ===="
} >>"$LOG_FILE" 2>&1
