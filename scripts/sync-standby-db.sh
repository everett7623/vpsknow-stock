#!/bin/sh
# Pull latest Postgres dump from primary onto this standby host.
# Intended cron on standby only. Does NOT start worker/bot.
set -eu

PATH_APP="${PATH_APP:-/opt/vpsknow/vpsknow-stock}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.production.yml}"
PRIMARY_HOST="${PRIMARY_HOST:-168.119.246.220}"
SSH_KEY="${SSH_KEY:-/root/.ssh/vpsknow_standby_sync}"
LOG_FILE="${LOG_FILE:-/var/log/vpsknow-standby-sync.log}"

cd "$PATH_APP"

{
  echo "==== $(date -u +%Y-%m-%dT%H:%M:%SZ) sync start ===="
  DUMP="$(ssh -i "$SSH_KEY" -o BatchMode=yes -o StrictHostKeyChecking=accept-new \
    "root@${PRIMARY_HOST}" "cd ${PATH_APP} && COMPOSE_FILE=${COMPOSE_FILE} ./scripts/backup-postgres.sh >/dev/null && ls -1t backups/postgres-*.dump | head -n 1")"
  echo "remote_dump=${DUMP}"
  mkdir -p backups
  scp -i "$SSH_KEY" -o BatchMode=yes -o StrictHostKeyChecking=accept-new \
    "root@${PRIMARY_HOST}:${DUMP}" "root@${PRIMARY_HOST}:${DUMP}.sha256" backups/
  LOCAL_DUMP="backups/$(basename "$DUMP")"
  (cd backups && sha256sum -c "$(basename "$DUMP").sha256")

  docker compose -f "$COMPOSE_FILE" up -d postgres redis
  for i in $(seq 1 60); do
    docker compose -f "$COMPOSE_FILE" exec -T postgres pg_isready -U vpsknow -d vpsknow_stock && break
    sleep 2
  done
  docker compose -f "$COMPOSE_FILE" exec -T postgres pg_restore \
    -U vpsknow -d vpsknow_stock --clean --if-exists --no-owner --no-privileges \
    < "$LOCAL_DUMP" || true
  docker compose -f "$COMPOSE_FILE" exec -T postgres psql -U vpsknow -d vpsknow_stock \
    -c 'SELECT count(*) AS products FROM products;'

  # Keep app/telegram services down on standby.
  docker compose -f "$COMPOSE_FILE" stop web worker bot caddy migrate >/dev/null 2>&1 || true
  if docker ps --format '{{.Names}}' | grep -Eq 'worker|bot'; then
    echo "ERROR: worker/bot unexpectedly running on standby" >&2
    exit 2
  fi
  echo "==== sync ok ===="
} >>"$LOG_FILE" 2>&1
