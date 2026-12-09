#!/bin/sh
# Weekly safe host disk cleanup & usage check for VPSKnow Stock production VPS.
# Safely prunes stopped containers, unused Docker images (>7d), build cache, and
# oversized systemd journals. NEVER touches Docker named volumes (postgres/redis).
#
# Suggested weekly cron (Sunday 04:30 UTC):
#   30 4 * * 0 cd /opt/vpsknow/vpsknow-stock && ./scripts/cleanup-disk.sh >> /var/log/vpsknow-disk-cleanup.log 2>&1
set -eu

DISK_WARN_PERCENT="${DISK_WARN_PERCENT:-80}"
DISK_CRIT_PERCENT="${DISK_CRIT_PERCENT:-90}"
DOCKER_PRUNE_UNTIL="${DOCKER_PRUNE_UNTIL:-168h}"
JOURNAL_MAX_SIZE="${JOURNAL_MAX_SIZE:-200M}"

ts() {
  date -u +%Y-%m-%dT%H:%M:%SZ
}

disk_usage_pct() {
  df -P / | awk 'NR==2 { gsub(/%/, "", $5); print $5 }'
}

echo "$(ts) [disk-cleanup] start usage=$(disk_usage_pct)%"

if command -v docker >/dev/null 2>&1; then
  # Never pass --volumes: preserves postgres-data, redis-data, caddy-data.
  docker container prune -f --filter "until=${DOCKER_PRUNE_UNTIL}" >/dev/null 2>&1 || true
  docker image prune -af --filter "until=${DOCKER_PRUNE_UNTIL}" >/dev/null 2>&1 || true
  docker builder prune -af --filter "until=${DOCKER_PRUNE_UNTIL}" >/dev/null 2>&1 || true
  echo "$(ts) [disk-cleanup] docker system df:"
  docker system df || true
fi

if command -v journalctl >/dev/null 2>&1; then
  journalctl --vacuum-size="${JOURNAL_MAX_SIZE}" >/dev/null 2>&1 || true
fi

after_pct="$(disk_usage_pct)"
echo "$(ts) [disk-cleanup] done usage=${after_pct}%"

if [ "$after_pct" -ge "$DISK_CRIT_PERCENT" ]; then
  echo "$(ts) [disk-cleanup] CRITICAL root disk usage ${after_pct}% >= ${DISK_CRIT_PERCENT}%" >&2
  exit 2
fi

if [ "$after_pct" -ge "$DISK_WARN_PERCENT" ]; then
  echo "$(ts) [disk-cleanup] WARNING root disk usage ${after_pct}% >= ${DISK_WARN_PERCENT}%" >&2
  exit 1
fi

exit 0
