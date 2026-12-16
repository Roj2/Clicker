# Android app

The app opens your own Clicker site full screen. The screens come from the Pi, so a deploy updates
them without a new APK. You need a new APK only when the app itself changes.

## Install it

1. Get `Clicker-vX.Y.Z-arm64.apk` (for example `Clicker-v0.2.1-arm64.apk`) from the repository's Releases page, or [build it yourself](#build-it).
   It needs a 64-bit phone with Android 7 or newer.
2. Open the file on the phone and allow installing from that app. Play Protect may say it has not seen
   the app before, which is normal for an app that is not in the Play Store.
3. Open **Clicker** and type the address you open Clicker with, for example `clicker.example.com`.
   You only do this once.
4. Log in with the code sent to your email, then pair the phone with a code from `clicker pair`.

To move to another address later: **Settings → Change address**. This unpairs the phone, because the
pairing belongs to the old address.

## Update it

Install the new APK over the old one. The address, login and pairing stay.

If Android says the app was not installed or conflicts with another one, the new APK was signed with a
different key. Uninstalling first works, but you must pair again, and the code comes from the Pi.

## Build it

You need Git Bash (on Windows), Node.js 24, Rust, JDK 17 and an Android SDK with an NDK.

```bash
rustup target add aarch64-linux-android   # once
npm install                               # once
npm run apk                               # makes apk/Clicker-arm64.apk
```

**Building your own copy for the first time?** Delete `scripts/signing-cert.sha256`, which belongs to
this project's key, then make your own with `npm run apk -- --new-key`. Change the app id
`dev.roji.clicker` if both versions should fit on one phone.

**Changed the app's Rust crates or Android libraries?** Run `npm run licenses` and commit
`frontend/licenses/app.json`. It is the Android half of Settings → Open-source licenses, and CI
fails when it is out of date. The Android libraries are listed by hand in
`scripts/licenses/android.json`: match it to `gen/android/app/build.gradle.kts` after a Tauri upgrade.

### Back up the signing key

The key is two files: `apk/signing.jks` and `apk/signing.password`. Git ignores them, so they exist only
on your PC. **Keep a copy of both somewhere safe.** Without them you can never update an installed app.
Anyone who has both can make an APK that your phone accepts as an update, so keep them private.

## Release on GitHub

The release workflow signs with the same key, so its APK installs over one you built yourself. Add the key
once, under **Settings → Secrets and variables → Actions → New repository secret**:

| Name | Value |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | the output of `base64 -w0 apk/signing.jks` |
| `ANDROID_KEYSTORE_PASSWORD` | the contents of `apk/signing.password` |

Then, for each release:

1. Write the changes under `## [Unreleased]` in `CHANGELOG.md`.
2. `npm run bump 0.2.0` sets that version for the Pi service, the website and the app.
3. `npm run apk`, then install it on a phone and test it.
4. Commit, then `git tag -a v0.2.0 -m "Clicker v0.2.0"`.
5. `git push origin master`, then `git push origin v0.2.0` as a separate push. The workflow builds
   the APK and publishes the release. Pushing both in one command can skip the release workflow.

If the key is missing or wrong, the workflow stops. It never signs with a temporary key.
