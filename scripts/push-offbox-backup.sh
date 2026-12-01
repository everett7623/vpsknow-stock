#!/bin/sh
# Create a Postgres+.env bundle on primary and push to off-box backup hosts.
# Targets file (root-only, chmod 600): /root/.vpsknow/offbox-targets.env
#   OFFBOX_HOSTS="host1 host2"
#   OFFBOX_SSH_KEY=/root/.ssh/vpsknow_offbox_backup
#   OFFBOX_SSH_USER=root        # prefer a restricted backup user
#   OFFBOX_KEEP=7
#   OFFBOX_AGE_RECIPIENT=age1...  # strongly recommended: asymmetric encryption
set -eu
umask 077

PATH_APP="${PATH_APP:-/opt/vpsknow/vpsknow-stock}"
COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.production.yml}"
TARGETS_FILE="${TARGETS_FILE:-/root/.vpsknow/offbox-targets.env}"
LOG_FILE="${LOG_FILE:-/var/log/vpsknow-offbox-backup.log}"

cd "$PATH_APP"
# shellcheck disable=SC1090
. "$TARGETS_FILE"

OFFBOX_SSH_KEY="${OFFBOX_SSH_KEY:-/root/.ssh/vpsknow_offbox_backup}"
OFFBOX_SSH_USER="${OFFBOX_SSH_USER:-root}"
OFFBOX_KEEP="${OFFBOX_KEEP:-7}"
REMOTE_DIR="${REMOTE_DIR:-/root/vpsknow-offbox-backup}"
OFFBOX_AGE_RECIPIENT="${OFFBOX_AGE_RECIPIENT:-}"

STAGE_DIR="$(mktemp -d /root/.vpsknow/tmp-offbox.XXXXXX)"
cleanup() {
  rm -rf "$STAGE_DIR"
}
trap cleanup EXIT INT TERM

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
  RAW_NAME="vpsknow-offbox-${STAMP}.tgz"
  RAW_PATH="${STAGE_DIR}/${RAW_NAME}"
  tar -czf "$RAW_PATH" -C "$PATH_APP" \
    "backups/$(basename "$DUMP")" \
    "backups/$(basename "$DUMP").sha256" \
    .env

  if [ -n "$OFFBOX_AGE_RECIPIENT" ]; then
    command -v age >/dev/null 2>&1 || { echo "ERROR: age is required when OFFBOX_AGE_RECIPIENT is set" >&2; exit 1; }
    UPLOAD_NAME="${RAW_NAME}.age"
    UPLOAD_PATH="${STAGE_DIR}/${UPLOAD_NAME}"
    age -r "$OFFBOX_AGE_RECIPIENT" -o "$UPLOAD_PATH" "$RAW_PATH"
    rm -f "$RAW_PATH"
  else
    echo "WARNING: OFFBOX_AGE_RECIPIENT is unset; bundle containing .env is not encrypted" >&2
    UPLOAD_NAME="$RAW_NAME"
    UPLOAD_PATH="$RAW_PATH"
  fi

  # Checksum must use basename so remote `sha256sum -c` works after scp.
  (cd "$STAGE_DIR" && sha256sum "$UPLOAD_NAME" >"${UPLOAD_NAME}.sha256")
  ls -lh "$UPLOAD_PATH"

  for host in $OFFBOX_HOSTS; do
    echo "-- push $host --"
    ssh -i "$OFFBOX_SSH_KEY" -o BatchMode=yes -o StrictHostKeyChecking=accept-new \
      "${OFFBOX_SSH_USER}@${host}" "mkdir -p '$REMOTE_DIR' && chmod 700 '$REMOTE_DIR' && df -h / | tail -n 1"
    scp -i "$OFFBOX_SSH_KEY" -o BatchMode=yes -o StrictHostKeyChecking=accept-new \
      "$UPLOAD_PATH" "${UPLOAD_PATH}.sha256" "${OFFBOX_SSH_USER}@${host}:${REMOTE_DIR}/"
    ssh -i "$OFFBOX_SSH_KEY" -o BatchMode=yes -o StrictHostKeyChecking=accept-new \
      "${OFFBOX_SSH_USER}@${host}" "cd '$REMOTE_DIR' && sha256sum -c '${UPLOAD_NAME}.sha256' && ls -1t vpsknow-offbox-*.tgz vpsknow-offbox-*.tgz.age 2>/dev/null | tail -n +$((OFFBOX_KEEP + 1)) | xargs -r rm -f && ls -1t vpsknow-offbox-*.sha256 2>/dev/null | tail -n +$((OFFBOX_KEEP + 1)) | xargs -r rm -f && ls -lh"
    echo "OK $host"
  done

  echo "==== offbox backup ok ===="
} >>"$LOG_FILE" 2>&1
