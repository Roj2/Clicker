#!/usr/bin/env bash
# Installs cloudflared and connects it to a tunnel created in the Cloudflare dashboard.
# Turn on the Access check in /etc/clicker/config.toml first.
#   sudo bash install-tunnel.sh <path-to-cloudflared.deb>
set -euo pipefail

DEB="${1:-}"
HERE="$(cd "$(dirname "$0")" && pwd)"
if [[ $EUID -ne 0 || ! -f "$DEB" ]]; then
  echo "usage: sudo bash install-tunnel.sh <path-to-cloudflared.deb>" >&2
  exit 2
fi

if ! grep -qE '^[[:space:]]*access_enabled[[:space:]]*=[[:space:]]*true' /etc/clicker/config.toml; then
  echo "refusing: access_enabled is not true in /etc/clicker/config.toml." >&2
  exit 1
fi

read -rsp "Paste the tunnel token (nothing will show), then press Enter: " TOKEN
echo
# The dashboard's copy button gives a whole install command; the token is its last word.
TOKEN="${TOKEN%"${TOKEN##*[![:space:]]}"}"
TOKEN="${TOKEN##*[[:space:]]}"
if ! grep -q '"t"' < <(printf '%s' "$TOKEN" | base64 -d 2>/dev/null); then
  echo "refusing: that does not look like a tunnel token. Nothing was changed." >&2
  exit 1
fi

dpkg -i "$DEB" >/dev/null
install -d -m 700 /etc/cloudflared
(umask 077 && printf '%s' "$TOKEN" > /etc/cloudflared/token)
chmod 600 /etc/cloudflared/token
install -m 644 "$HERE/cloudflared.service" /etc/systemd/system/cloudflared.service
systemctl daemon-reload
systemctl enable cloudflared >/dev/null 2>&1
if ! systemctl restart cloudflared; then
  echo "The tunnel did not connect. See: journalctl -u cloudflared -n 30" >&2
  exit 1
fi
echo "Tunnel connected: $(systemctl is-active cloudflared)"
