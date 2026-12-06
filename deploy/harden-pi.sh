#!/usr/bin/env bash
# Security hardening for the Clicker Pi. Run once, after install-pi.sh and after confirming that
# key-based SSH works:   sudo bash harden-pi.sh <deploy-user>
#
# - SSH: keys only (no passwords), no root login, 3 tries per connection.
# - Firewall (nftables): drop everything inbound except SSH and mDNS from the Pi's own LAN, plus
#   what the network itself needs (DHCP, ping, IPv6 neighbour discovery). Clicker needs no inbound
#   port at all: it listens on 127.0.0.1 and the Cloudflare tunnel connects outwards.
# - rpcbind (an NFS helper Clicker does not use) is switched off.
# - Security updates install automatically (unattended-upgrades).
set -euo pipefail

DEPLOY_USER="${1:-${SUDO_USER:-}}"
if [[ $EUID -ne 0 || -z "$DEPLOY_USER" ]]; then
  echo "usage: sudo bash harden-pi.sh <deploy-user>" >&2
  exit 2
fi

KEYS="$(getent passwd "$DEPLOY_USER" | cut -d: -f6)/.ssh/authorized_keys"
if ! grep -qE '^(ssh-ed25519|ssh-rsa|ecdsa-sha2)' "$KEYS" 2>/dev/null; then
  echo "refusing: $KEYS has no SSH key. Turning off passwords now would lock you out." >&2
  exit 1
fi

LAN="$(ip -o -4 route show scope link | awk '/proto kernel/ {print $1; exit}')"
if [[ -z "$LAN" ]]; then
  echo "refusing: could not work out this Pi's LAN (e.g. 192.168.1.0/24)." >&2
  exit 1
fi
echo "LAN allowed for SSH: $LAN"

cat > /etc/ssh/sshd_config.d/10-clicker-hardening.conf <<'EOF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
PubkeyAuthentication yes
MaxAuthTries 3
EOF
sshd -t
systemctl reload ssh

for unit in rpcbind.socket rpcbind.service; do
  systemctl disable --now "$unit" >/dev/null 2>&1 || true
done

apt-get install -y --no-install-recommends nftables unattended-upgrades >/dev/null

cat > /etc/nftables.conf <<EOF
#!/usr/sbin/nft -f
flush ruleset

table inet filter {
  chain input {
    type filter hook input priority 0; policy drop;
    iif lo accept
    ct state established,related accept
    ct state invalid drop
    ip saddr $LAN tcp dport 22 accept
    ip saddr $LAN udp dport 5353 accept
    udp dport { 68, 546 } accept
    ip protocol icmp icmp type { echo-request, destination-unreachable, time-exceeded } accept
    meta l4proto ipv6-icmp accept
  }
  chain forward {
    type filter hook forward priority 0; policy drop;
  }
  chain output {
    type filter hook output priority 0; policy accept;
  }
}
EOF
nft -c -f /etc/nftables.conf
systemctl enable nftables >/dev/null
systemctl restart nftables

cat > /etc/apt/apt.conf.d/20auto-upgrades <<'EOF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
EOF
systemctl enable --now unattended-upgrades >/dev/null 2>&1 || true

echo "Hardened. Keep this SSH session open and test a NEW one from the PC before closing it."
