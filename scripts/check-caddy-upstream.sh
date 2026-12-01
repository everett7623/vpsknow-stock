#!/bin/sh
# Detect Caddy reverse_proxy hijacks (unexpected upstream dial targets).
# Works both when Caddy admin API is disabled (`admin off`) via `caddy adapt`
# and when enabled via `127.0.0.1:2019/config/`.
# Intended for cron on the production VPS, e.g.:
#   */5 * * * * cd /opt/vpsknow/vpsknow-stock && ./scripts/check-caddy-upstream.sh >> /var/log/vpsknow-caddy-guard.log 2>&1
set -eu

COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.production.yml}"
EXPECTED_DIAL="${EXPECTED_CADDY_DIAL:-web:3000}"
ALERT_FILE="${CADDY_GUARD_ALERT_FILE:-/var/log/vpsknow-caddy-guard.alert}"

compose() {
  docker compose -f "$COMPOSE_FILE" "$@"
}

if ! compose ps --status running --services 2>/dev/null | grep -qx caddy; then
  echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) ERROR caddy service not running" >&2
  exit 2
fi

# Prefer live admin API when enabled; otherwise adapt the read-only mounted Caddyfile.
config_json="$(compose exec -T caddy wget -qO- http://127.0.0.1:2019/config/ 2>/dev/null || true)"
if [ -z "$config_json" ]; then
  config_json="$(compose exec -T caddy caddy adapt --config /etc/caddy/Caddyfile --adapter caddyfile 2>/dev/null || true)"
fi
if [ -z "$config_json" ]; then
  echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) ERROR unable to inspect Caddy config" >&2
  exit 2
fi

dials="$(printf '%s' "$config_json" | tr -d '\n' | grep -oE '"dial":"[^"]+"' | sort -u || true)"
if [ -z "$dials" ]; then
  echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) ERROR no dial targets found in Caddy config" >&2
  exit 2
fi

unexpected="$(printf '%s\n' "$dials" | grep -v "\"dial\":\"${EXPECTED_DIAL}\"" || true)"
if [ -n "$unexpected" ]; then
  ts="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  {
    echo "$ts CRITICAL unexpected Caddy upstream(s):"
    printf '%s\n' "$unexpected"
    echo "expected: \"dial\":\"${EXPECTED_DIAL}\""
  } | tee "$ALERT_FILE" >&2
  exit 1
fi

# Also flag known-bad MITM listeners on the host.
if command -v ss >/dev/null 2>&1; then
  if ss -lntp 2>/dev/null | grep -Eq '[:.]12727\b'; then
    ts="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
    echo "$ts CRITICAL host listener on :12727 (historical MITM port)" | tee "$ALERT_FILE" >&2
    exit 1
  fi
fi

echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) OK dial=${EXPECTED_DIAL}"
rm -f "$ALERT_FILE"
exit 0
