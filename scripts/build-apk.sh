#!/usr/bin/env bash
# Builds and signs apk/Clicker-arm64.apk on this PC. Run from Git Bash: npm run apk
set -euo pipefail
cd "$(dirname "$0")/.."

export JAVA_HOME="${JAVA_HOME:-$HOME/scoop/apps/temurin17-jdk/current}"
export PATH="$JAVA_HOME/bin:$PATH"

# ANDROID_HOME can point at an empty install, which only fails much later with a confusing Gradle
# error, so take the first folder that really holds an NDK and build tools.
filled() { [ -n "$(ls -A "$1" 2>/dev/null)" ]; }
SDK=
for dir in "${ANDROID_HOME:-}" "${ANDROID_SDK_ROOT:-}" C:/Android/sdk "${LOCALAPPDATA:-}/Android/Sdk" "$HOME/Android/Sdk"; do
  if [ -n "$dir" ] && filled "$dir/ndk" && filled "$dir/build-tools"; then SDK="$dir"; break; fi
done
[ -n "$SDK" ] || { echo "error: no Android SDK with an NDK and build tools. Set ANDROID_HOME." >&2; exit 1; }
export ANDROID_HOME="$SDK" ANDROID_SDK_ROOT="$SDK"
NDK_HOME="$SDK/ndk/$(ls "$SDK/ndk" | sort -V | tail -1)"
export NDK_HOME ANDROID_NDK_ROOT="$NDK_HOME"

if [ "${1:-}" = "--new-key" ]; then exec bash scripts/sign-apk.sh --new-key; fi
if [ "${1:-}" != "--unsigned" ] && { [ ! -s apk/signing.jks ] || [ ! -s apk/signing.password ]; }; then
  echo "No signing key. Restore apk/signing.jks and apk/signing.password from your backup." >&2
  exit 1
fi

bash scripts/android-prepare.sh
(cd mobile && npx tauri android build --apk --target aarch64)
UNSIGNED=mobile/src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release-unsigned.apk
[ -f "$UNSIGNED" ] || { echo "error: the build produced no APK" >&2; exit 1; }
if [ "${1:-}" = "--unsigned" ]; then echo "Built $UNSIGNED"; exit 0; fi

bash scripts/sign-apk.sh "$UNSIGNED" apk/Clicker-arm64.apk
