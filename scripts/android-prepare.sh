#!/usr/bin/env bash
# Generates mobile/src-tauri/gen/android and applies our Kotlin, icons and manifest settings.
# gen/ is build output (gitignored), so these edits can't live there. Safe to run again.
set -euo pipefail
cd "$(dirname "$0")/.."

SRC=mobile/src-tauri
GEN=$SRC/gen/android
[ -d "$GEN" ] || (cd mobile && npx tauri android init --ci)

MAIN=$GEN/app/src/main
cp -R "$SRC/icons/android/." "$MAIN/res/"
mkdir -p "$MAIN/res/xml"
cp "$SRC/android/data_extraction_rules.xml" "$MAIN/res/xml/"

KOTLIN=$MAIN/java/dev/roji/clicker
[ -f "$KOTLIN/MainActivity.kt" ] || { echo "error: $KOTLIN/MainActivity.kt is missing. Did the app id change?" >&2; exit 1; }
cp "$SRC"/android/*.kt "$KOTLIN/"

MANIFEST=$MAIN/AndroidManifest.xml
grep -q 'android:allowBackup' "$MANIFEST" ||
  sed -i 's|<application|<application android:allowBackup="false" android:dataExtractionRules="@xml/data_extraction_rules"|' "$MANIFEST"
grep -q 'android:windowSoftInputMode' "$MANIFEST" ||
  sed -i 's|android:name=".MainActivity"|android:name=".MainActivity" android:windowSoftInputMode="adjustResize"|' "$MANIFEST"

# Lets the app find the default browser, which downloads updates (see openInBrowser in Bridge.kt).
grep -q '<queries>' "$MANIFEST" ||
  sed -i 's|^\(\s*\)<application|\1<queries><intent><action android:name="android.intent.action.VIEW" /><category android:name="android.intent.category.BROWSABLE" /><data android:scheme="https" /></intent></queries>\n\1<application|' "$MANIFEST"

for setting in 'android:allowBackup="false"' '@xml/data_extraction_rules' 'android:windowSoftInputMode="adjustResize"' '<queries>'; do
  grep -qF "$setting" "$MANIFEST" || { echo "error: $setting did not reach $MANIFEST" >&2; exit 1; }
done
echo "Android project ready: $GEN"
