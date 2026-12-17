# Changelog

All notable changes to Clicker are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and versions follow
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.7] - 2026-12-18

### Changed

- Software update shows the circling-arrows icon when tapping it checks again, and keeps the chevron
  for when an update is ready to open.
- When GitHub's hourly limit for your internet connection is used up, Software update says how many
  minutes to wait instead of "Couldn't check for updates".

## [0.2.6] - 2026-12-18

### Fixed

- Scrolling to the bottom of Settings no longer lifts the tab bar and leaves an empty strip under it.
  Two labels meant for screen readers made the whole page taller than the screen.

## [0.2.5] - 2026-12-18

### Added

- The Android app checks GitHub for a newer version when it opens. When one is out, the Settings tab
  and Settings → About → Software update get a red badge, like on an iPhone; tapping the row checks
  right away otherwise. The phone's browser downloads the APK and Android installs it over the app,
  so the pairing stays.
- Settings → About in the app shows the app's own version next to the Pi's.

### Security

- The Android app's Rust packages are now checked for known vulnerabilities on every push. The first
  check found two advisories in `serde_json`, fixed by updating it to 1.0.157.

## [0.2.4] - 2026-12-16

### Changed

- When the phone loses its connection while Clicker is open, Home now says "No internet
  connection. Check your phone's Wi-Fi or mobile data." (or, when the phone is online but still
  can't connect, the same advice as the start screen) instead of blaming the Pi with "Pi
  unreachable. Is it powered and online?"
- Home checks the Pi again as soon as the phone is back online, so the message clears right away.

## [0.2.3] - 2026-12-16

### Changed

- When Cloudflare answers because the Pi can't be reached (for example while it restarts), the app
  now says "Can't reach the Pi right now. It may be restarting. Try again in a minute." instead of
  "The Pi answered unexpectedly."
- License texts on the Open-source licenses page read as normal paragraphs. They used to break
  into ragged half-lines on a phone screen.

## [0.2.2] - 2026-12-16

### Added

- Settings → About now shows the author, links to the source code, the MIT license and a place to
  report a problem. In the Android app they open in the phone's browser.
- An Open-source licenses page lists every package the web app and the Android app ship, with
  each one's license text. The list is generated when the app is built.
- Photos of the finished build in the README and the hardware guide.

## [0.2.1] - 2026-12-15

### Added

- The activity log shows when the PC turned on or off, as seen by the Pi. If no press came from
  Clicker just before, the entry says "Not from Clicker", which is how a crash, the case button or a
  shutdown from Windows shows up. (A power cut turns the Pi off too, so it only shows as Clicker
  starting again.)
- Times show as 12-hour (2:05 PM) by default. Settings → Appearance → Time switches to 24-hour.

### Changed

- Home's Recent list leaves out the PC turning on or off after a press, because the press is
  already there. Unexpected changes still show.
- "Pi service started" is now "Clicker started".
- The app's own Connecting and address screens follow the theme chosen in Clicker instead of the
  phone's, so they no longer switch from dark to light.

### Fixed

- The power button no longer says "Power on" for a moment while the status is still loading.

## [0.2.0] - 2026-12-07

### Added

- An Android app. It opens your own Clicker full screen, asks for the address once, and keeps the
  pairing in the phone's secure storage. See `docs/android.md`.
- Updates install over the old app and keep the pairing, whether the APK was built on a PC or by GitHub.
- The back gesture closes what is open, then goes to Home, then leaves the app.
- If Clicker can't be reached, the app offers Try again and Change address.

### Changed

- The Pi service, the website and the app now share one version number.
