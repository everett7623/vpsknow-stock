#!/bin/sh
# Baseline hardening for VPSKnow primary/standby hosts.
# Set SSH_DISABLE_PASSWORD_AUTH=1 once Ed25519 SSH keys are verified (strongly recommended).
set -eu

export DEBIAN_FRONTEND=noninteractive
SSH_DISABLE_PASSWORD_AUTH="${SSH_DISABLE_PASSWORD_AUTH:-0}"

echo "== packages =="
apt-get update -y
apt-get install -y ufw fail2ban unattended-upgrades apt-listchanges curl ca-certificates logrotate

echo "== unattended upgrades =="
cat >/etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
EOF

echo "== sysctl network hardening =="
cat >/etc/sysctl.d/99-vpsknow-harden.conf <<'EOF'
net.ipv4.tcp_syncookies = 1
net.ipv4.conf.all.rp_filter = 1
net.ipv4.conf.default.rp_filter = 1
net.ipv4.conf.all.accept_redirects = 0
net.ipv6.conf.all.accept_redirects = 0
net.ipv4.conf.all.send_redirects = 0
net.ipv4.conf.all.accept_source_route = 0
EOF
sysctl --system >/dev/null

echo "== sshd harden =="
mkdir -p /etc/ssh/sshd_config.d
if [ "$SSH_DISABLE_PASSWORD_AUTH" = "1" ]; then
  if [ ! -s /root/.ssh/authorized_keys ]; then
    echo "ERROR: refusing to disable password auth while /root/.ssh/authorized_keys is empty" >&2
    exit 1
  fi
  PERMIT_ROOT="prohibit-password"
  PASS_AUTH="no"
else
  PERMIT_ROOT="yes"
  PASS_AUTH="yes"
  echo "WARNING: SSH password auth still enabled. Re-run with SSH_DISABLE_PASSWORD_AUTH=1 after verifying SSH keys."
fi

cat >/etc/ssh/sshd_config.d/99-vpsknow-harden.conf <<EOF
PermitRootLogin ${PERMIT_ROOT}
PasswordAuthentication ${PASS_AUTH}
PubkeyAuthentication yes
KbdInteractiveAuthentication no
X11Forwarding no
AllowAgentForwarding no
AllowTcpForwarding no
ClientAliveInterval 120
ClientAliveCountMax 2
LoginGraceTime 30
MaxAuthTries 3
MaxSessions 3
EOF
sshd -t
systemctl reload ssh || systemctl reload sshd

echo "== fail2ban =="
cat >/etc/fail2ban/jail.d/sshd.local <<'EOF'
[sshd]
enabled = true
port = ssh
filter = sshd
backend = systemd
maxretry = 4
findtime = 10m
bantime = 1h
EOF
systemctl enable --now fail2ban
systemctl restart fail2ban
fail2ban-client status sshd >/dev/null

echo "== logrotate for cron logs =="
cat >/etc/logrotate.d/vpsknow <<'EOF'
/var/log/vpsknow-*.log {
    weekly
    rotate 8
    compress
    delaycompress
    missingok
    notifempty
    create 0640 root adm
}
EOF

echo "== ufw =="
ufw --force reset
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp comment 'SSH'
ufw allow 80/tcp comment 'HTTP'
ufw allow 443/tcp comment 'HTTPS'
ufw allow 443/udp comment 'HTTP3'
ufw --force enable
ufw status verbose

echo "== docker exposure check =="
# Postgres/Redis must not be published on host.
if ss -lntp | grep -Eq '[:.](5432|6379)\b'; then
  echo "WARNING: postgres/redis appear published on host" >&2
  ss -lntp | grep -E '[:.](5432|6379)\b' || true
else
  echo "OK: postgres/redis not published on host"
fi

echo "HARDEN_OK"
