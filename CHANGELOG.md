# Changelog

All notable changes to Clicker are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.0] - 2026-12-07

### Added

- An Android app. It opens your own Clicker full screen, asks for the address once, and keeps the
  pairing in the phone's secure storage. See `docs/android.md`.
- Updates install over the old app and keep the pairing, whether the APK was built on a PC or by GitHub.
- The back gesture closes what is open, then goes to Home, then leaves the app.
- If Clicker can't be reached, the app offers Try again and Change address.

### Changed

- The Pi service, the website and the app now share one version number.
