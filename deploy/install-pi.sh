#!/usr/bin/env bash
# One-time setup on the Pi. Run as: sudo bash install-pi.sh <deploy-user>
# Safe to run again; it only creates what is missing.
set -euo pipefail

DEPLOY_USER="${1:-${SUDO_USER:-}}"
if [[ $EUID -ne 0 || -z "$DEPLOY_USER" ]]; then
  echo "usage: sudo bash install-pi.sh <deploy-user>" >&2
  exit 2
fi

apt-get install -y --no-install-recommends python3-venv python3-lgpio >/dev/null

id clicker >/dev/null 2>&1 || useradd --system --home-dir /var/lib/clicker --shell /usr/sbin/nologin clicker
usermod -aG gpio clicker

install -d -o "$DEPLOY_USER" -g "$DEPLOY_USER" -m 755 /opt/clicker
install -d -o clicker -g clicker -m 2770 /var/lib/clicker
install -d -o root -g clicker -m 750 /etc/clicker

if [[ ! -f /etc/clicker/config.toml ]]; then
  install -o root -g clicker -m 640 "$(dirname "$0")/config.toml.example" /etc/clicker/config.toml
fi

if [[ ! -x /opt/clicker/venv/bin/python ]]; then
  sudo -u "$DEPLOY_USER" python3 -m venv --system-site-packages /opt/clicker/venv
fi

install -o root -g root -m 644 "$(dirname "$0")/clicker.service" /etc/systemd/system/clicker.service

# The deploy user may restart the service and run the CLI as the service user, and nothing else.
cat > /etc/sudoers.d/clicker <<SUDOERS
$DEPLOY_USER ALL=(root) NOPASSWD: /usr/bin/systemctl restart clicker, /usr/bin/systemctl status clicker
$DEPLOY_USER ALL=(clicker) NOPASSWD: /opt/clicker/venv/bin/clicker
SUDOERS
chmod 440 /etc/sudoers.d/clicker
visudo -cf /etc/sudoers.d/clicker >/dev/null

cat > /usr/local/bin/clicker <<'WRAPPER'
#!/bin/sh
exec sudo -n -u clicker /opt/clicker/venv/bin/clicker --config /etc/clicker/config.toml "$@"
WRAPPER
chmod 755 /usr/local/bin/clicker

systemctl daemon-reload
systemctl enable clicker >/dev/null
echo "Installed. Next, from the PC: scripts/deploy.sh"
