#!/bin/sh
# Create a Postgres+.env bundle on primary and push to off-box backup hosts.
# Targets file (root-only): /root/.vpsknow/offbox-targets.env
#   OFFBOX_HOSTS="host1 host2"
#   OFFBOX_SSH_KEY=/root/.ssh/vpsknow_offbox_backup
#   OFFBOX_KEEP=7
set -eu

PATH_APP="${PATH_APP:-/opt/vpsknow/vpsknow-stock}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.production.yml}"
TARGETS_FILE="${TARGETS_FILE:-/root/.vpsknow/offbox-targets.env}"
LOG_FILE="${LOG_FILE:-/var/log/vpsknow-offbox-backup.log}"

cd "$PATH_APP"
# shellcheck disable=SC1090
. "$TARGETS_FILE"

OFFBOX_SSH_KEY="${OFFBOX_SSH_KEY:-/root/.ssh/vpsknow_offbox_backup}"
OFFBOX_KEEP="${OFFBOX_KEEP:-7}"
REMOTE_DIR="${REMOTE_DIR:-/root/vpsknow-offbox-backup}"

{
  echo "==== $(date -u +%Y-%m-%dT%H:%M:%SZ) offbox backup start ===="
  test -n "${OFFBOX_HOSTS:-}"
  test -f "$OFFBOX_SSH_KEY"

  COMPOSE_FILE="$COMPOSE_FILE" ./scripts/backup-postgres.sh
  DUMP="$(ls -1t backups/postgres-*.dump | head -n 1)"
  test -f "$DUMP"
  test -f "$DUMP.sha256"
  test -f .env

  STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
  BUNDLE_NAME="vpsknow-offbox-${STAMP}.tgz"
  BUNDLE="/tmp/${BUNDLE_NAME}"
  tar -czf "$BUNDLE" -C "$PATH_APP" \
    "backups/$(basename "$DUMP")" \
    "backups/$(basename "$DUMP").sha256" \
    .env
  # checksum must use basename so remote `sha256sum -c` works after scp
  (cd /tmp && sha256sum "$BUNDLE_NAME" >"${BUNDLE_NAME}.sha256")
  ls -lh "$BUNDLE"

  for host in $OFFBOX_HOSTS; do
    echo "-- push $host --"
    ssh -i "$OFFBOX_SSH_KEY" -o BatchMode=yes -o StrictHostKeyChecking=accept-new \
      "root@${host}" "mkdir -p '$REMOTE_DIR' && df -h / | tail -n 1"
    scp -i "$OFFBOX_SSH_KEY" -o BatchMode=yes -o StrictHostKeyChecking=accept-new \
      "$BUNDLE" "/tmp/${BUNDLE_NAME}.sha256" "root@${host}:${REMOTE_DIR}/"
    ssh -i "$OFFBOX_SSH_KEY" -o BatchMode=yes -o StrictHostKeyChecking=accept-new \
      "root@${host}" "cd '$REMOTE_DIR' && sha256sum -c '${BUNDLE_NAME}.sha256' && ls -1t vpsknow-offbox-*.tgz 2>/dev/null | tail -n +$((OFFBOX_KEEP + 1)) | xargs -r rm -f && ls -1t vpsknow-offbox-*.tgz.sha256 2>/dev/null | tail -n +$((OFFBOX_KEEP + 1)) | xargs -r rm -f && ls -lh"
    echo "OK $host"
  done

  rm -f "$BUNDLE" "/tmp/${BUNDLE_NAME}.sha256"
  echo "==== offbox backup ok ===="
} >>"$LOG_FILE" 2>&1
