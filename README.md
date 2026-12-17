# Clicker

![Clicker — the home screen, PIN sheet and activity log](docs/preview.png)

**Turn your home PC on from anywhere.** A Raspberry Pi sits next to the PC with a small relay
wired to the motherboard's power-switch pins. A phone-first web app tells you whether the PC is
on, and presses the power button for you: power on, a proper Windows shut down, or a hard force
off for a frozen machine. Every press needs your PIN and is written to an activity log.

The case's own power button keeps working: the relay is wired in parallel with it, without
cutting a single cable.

![Clicker's Raspberry Pi 3B in a clear case with the relay module on top](docs/images/hardware-case.webp)

The real thing: a Raspberry Pi 3B with the relay on top. See [docs/hardware.md](docs/hardware.md)
for the parts and the wiring.

## Personal project & disclaimer

This is a **personal tool**, built around my own setup (a Raspberry Pi 3, one PC, one owner).
It is not a product and has no support guarantees. You're welcome to read it, fork it or borrow
from it, at your own risk.

> Provided **as-is, without warranty of any kind** (see [LICENSE](./LICENSE)). It wires into your PC's power switch and can force the PC off. Wire it with the PC unplugged,
> follow the bench test before connecting it, and save your work before testing **Force off**.

## What it does

- ⏻ **Power on, Shut down, Force off.** A short press starts the PC, or asks Windows to shut
  down if it is already on. Force off holds the button for 6 s, behind a warning and a
  1.5 s press-and-hold.
- 🟢 **Live status.** The Pi checks whether the PC answers on the network and shows On / Off /
  Unknown, then follows a press through "Starting…" to "On".
- 🔐 **PIN on every press.** Six digits, five tries, then a 15-minute lock. A child holding the
  phone can look but not press.
- 📱 **Pairing, not passwords.** `clicker pair` on the Pi prints a one-time code; each phone or
  browser gets its own token that can be removed from Settings.
- 🧾 **Activity log.** Every press, wrong PIN, pairing and removal, and when the PC really turned
  on or off, even when it wasn't Clicker. Filter by power or security,
  and tap an entry for the device, IP, country and browser.
- 🌗 **Light, dark or system theme**, built mobile-first with Heroicons.
- 🤖 **Android app** that keeps the pairing in the phone's secure storage and tells you when a new
  version is out ([guide](docs/android.md)).

## How it works

```
Phone ──HTTPS──▶ Cloudflare Access (email code) ──Tunnel──▶ Raspberry Pi
                                                            ├─ clicker service (127.0.0.1 only)
                                                            ├─ GPIO17 ──▶ relay ──▶ PC power switch
                                                            └─ ping ──▶ PC (is it on?)
```

- **Pi service** — Python, FastAPI and SQLite, run by systemd as a locked-down user. It decides
  the pulse lengths itself (0.5 s press, 6 s hold, never more than 8 s), allows one press at a
  time with a 10 s cooldown, and keeps the GPIO pin low through boot and on any error.
- **Web app** — React, Vite, TypeScript and Tailwind, served by the Pi.
- **Reaching it from outside** — a Cloudflare Tunnel opened by the Pi, behind Cloudflare Access.
  No router ports are opened.

## Status

| Part | State |
|---|---|
| Pi service, web app, pairing, PIN, activity log | ✅ running on the Pi |
| Relay wiring and bench test | ✅ passed ([results](docs/hardware.md#bench-test-results--2026-12-06)) |
| PC on/off detection | ✅ working (one Windows firewall rule) |
| Pi hardening (key-only SSH, firewall, auto-updates) | ✅ applied |
| Relay connected to the PC's power switch | ✅ working ([results](docs/hardware.md#first-weeks-on-the-pc--2026-12-12-to-2026-12-15)) |
| Cloudflare Tunnel + Access, phone over mobile data | ✅ working |
| Android app ([guide](docs/android.md)) | ✅ working, tested on a phone |

## Docs

| Doc | What's in it |
|---|---|
| [Hardware](docs/hardware.md) | This Pi's specs, the pinout, relay wiring, bench test, connecting to the PC |
| [Architecture](docs/architecture.md) | Modules, HTTP API, error codes, activity log actions |
| [Security](docs/security.md) | Access, pairing, PIN, relay safety, Pi hardening, the PC firewall rule |
| [Deployment](docs/deployment.md) | One-time Pi setup, the PC firewall rule, hardening, Cloudflare, deploys, on-Pi commands |
| [Android app](docs/android.md) | Installing, updating, building and releasing the app, and its signing key |
| [Local development](docs/local-development.md) | Running everything on a PC in simulation, tests, end-to-end QA |

## Quick start (simulation, no Pi needed)

Needs Python 3.11+ and Node.js 24+.

```bash
cd backend && py -3.12 -m venv .venv && .venv/Scripts/python -m pip install -e ".[dev]"
.venv/Scripts/python -m pytest -q
CLICKER_SIM=1 CLICKER_DB=clicker-sim.db .venv/Scripts/python -m uvicorn clicker.app:factory --factory --port 8080

cd ../frontend && npm install && npm run dev      # http://127.0.0.1:5173
```

A simulated PC boots when "pressed", so the whole flow works on one machine. See
[Local development](docs/local-development.md) for pairing codes and the simulation controls.

## License

[MIT](./LICENSE)
