#!/usr/bin/env bash
# Signs an APK with the permanent key and checks the result. Android only installs an update that has
# the same signature as the app on the phone, so this must never use any other key.
#   scripts/sign-apk.sh <unsigned.apk> <signed.apk>
#   scripts/sign-apk.sh --new-key     once, for a new project of your own
# Needs ANDROID_HOME and JAVA_HOME (build-apk.sh sets both).
set -euo pipefail
cd "$(dirname "$0")/.."

KEY=apk/signing.jks
PASSWORD=apk/signing.password
CERT=scripts/signing-cert.sha256

tool() {
  local dir
  dir="$ANDROID_HOME/build-tools/$(ls "$ANDROID_HOME/build-tools" | sort -V | tail -1)"
  for name in "$1" "$1.exe" "$1.bat"; do
    [ -f "$dir/$name" ] && { echo "$dir/$name"; return; }
  done
  echo "error: $1 is missing from $dir" >&2
  exit 1
}

if [ "${1:-}" = "--new-key" ]; then
  for existing in "$KEY" "$PASSWORD" "$CERT"; do
    [ ! -e "$existing" ] || { echo "refusing: $existing exists. A new key would stop every installed app from updating." >&2; exit 1; }
  done
  mkdir -p apk
  (umask 077 && node -e 'process.stdout.write(require("crypto").randomBytes(24).toString("base64url"))' > "$PASSWORD")
  keytool -genkeypair -keystore "$KEY" -storetype PKCS12 -alias clicker -keyalg RSA -keysize 4096 -validity 10950 \
    -storepass:file "$PASSWORD" -keypass:file "$PASSWORD" -dname "CN=Clicker" >/dev/null 2>&1
  keytool -exportcert -keystore "$KEY" -alias clicker -storepass:file "$PASSWORD" 2>/dev/null | sha256sum | cut -d' ' -f1 > "$CERT"
  echo "Created $KEY and $PASSWORD. Back up BOTH now: without them, installed apps can never be updated."
  exit 0
fi

UNSIGNED="${1:?usage: sign-apk.sh <unsigned.apk> <signed.apk>}"
SIGNED="${2:?usage: sign-apk.sh <unsigned.apk> <signed.apk>}"
if [ ! -s "$KEY" ] || [ ! -s "$PASSWORD" ]; then
  echo "No signing key. Restore $KEY and $PASSWORD from your backup." >&2
  exit 1
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
"$(tool zipalign)" -f 4 "$UNSIGNED" "$TMP/aligned.apk"
"$(tool apksigner)" sign --ks "$KEY" --ks-pass "file:$PASSWORD" --ks-key-alias clicker --out "$TMP/signed.apk" "$TMP/aligned.apk"

FOUND="$("$(tool apksigner)" verify --print-certs "$TMP/signed.apk" | tr -d '\r' | sed -n 's/.*certificate SHA-256 digest: //p' | head -1)"
if [ "$FOUND" != "$(tr -d '\r\n' < "$CERT")" ]; then
  echo "error: this is not the permanent key ($CERT). The APK would not install as an update." >&2
  exit 1
fi
cp "$TMP/signed.apk" "$SIGNED"
echo "Signed with the permanent key: $SIGNED"
