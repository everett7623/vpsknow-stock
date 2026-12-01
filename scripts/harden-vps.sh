#!/bin/sh
# Baseline hardening for VPSKnow primary/standby hosts.
# Keeps password SSH working (fail2ban-protected) to avoid lockout.
set -eu

export DEBIAN_FRONTEND=noninteractive

echo "== packages =="
apt-get update -y
apt-get install -y ufw fail2ban unattended-upgrades apt-listchanges curl ca-certificates

echo "== unattended upgrades =="
cat >/etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
EOF

echo "== sshd harden =="
mkdir -p /etc/ssh/sshd_config.d
cat >/etc/ssh/sshd_config.d/99-vpsknow-harden.conf <<'EOF'
PermitRootLogin yes
PasswordAuthentication yes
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
systemctl reload ssh || systemctl reload sshd

echo "== fail2ban =="
cat >/etc/fail2ban/jail.d/sshd.local <<'EOF'
[sshd]
enabled = true
port = ssh
filter = sshd
logpath = %(sshd_log)s
backend = %(sshd_backend)s
maxretry = 4
findtime = 10m
bantime = 1h
EOF
systemctl enable --now fail2ban
fail2ban-client status sshd >/dev/null

echo "== ufw =="
ufw --force reset
ufw default deny incoming
ufw default allow outgoing
ufw allow 22/tcp comment 'SSH'
ufw allow 80/tcp comment 'HTTP'
ufw allow 443/tcp comment 'HTTPS'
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
