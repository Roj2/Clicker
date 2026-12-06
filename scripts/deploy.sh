#!/usr/bin/env bash
# Build on this PC and ship to the Pi. Needs install-pi.sh to have run once on the Pi.
#   scripts/deploy.sh [user@host]
# The target can also come from CLICKER_PI or from scripts/deploy.local (gitignored), e.g.
#   CLICKER_PI=pi@192.168.1.50
set -euo pipefail
cd "$(dirname "$0")/.."

[ -f scripts/deploy.local ] && . scripts/deploy.local
PI="${1:-${CLICKER_PI:-}}"
[ -n "$PI" ] || { echo "usage: scripts/deploy.sh user@pi-address (or set CLICKER_PI in scripts/deploy.local)" >&2; exit 2; }
KEY="${CLICKER_SSH_KEY:-$HOME/.ssh/id_ed25519_clicker}"
SSH=(ssh -i "$KEY" -o BatchMode=yes "$PI")

npm --prefix frontend run build >/dev/null
echo "built frontend"

tar czf - --exclude='.venv' --exclude='__pycache__' --exclude='*.egg-info' --exclude='backend/tests' \
  backend/pyproject.toml backend/clicker frontend/dist \
  | "${SSH[@]}" 'set -e; rm -rf /opt/clicker/app.new; mkdir -p /opt/clicker/app.new; tar xzf - -C /opt/clicker/app.new'
echo "copied to $PI"

"${SSH[@]}" 'set -e
  /opt/clicker/venv/bin/pip install -q --prefer-binary /opt/clicker/app.new/backend
  rm -rf /opt/clicker/app.old
  [ -d /opt/clicker/app ] && mv /opt/clicker/app /opt/clicker/app.old
  mv /opt/clicker/app.new /opt/clicker/app
  sudo -n systemctl restart clicker
  for i in $(seq 1 30); do curl -fsS http://127.0.0.1:8080/api/health && exit 0; sleep 1; done
  echo "service did not come up; see: journalctl -u clicker -n 50" >&2; exit 1'
echo
echo "deployed and healthy"
