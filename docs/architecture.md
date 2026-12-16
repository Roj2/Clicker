# Architecture

Clicker presses the power button of a PC at home from a phone, anywhere with a signal.

```
Phone (browser / Android app)
   │  HTTPS
   ▼
Cloudflare  ── Access: email one-time code, 1-month session
   │  Tunnel (the Pi connects out; no router ports are opened)
   ▼
Raspberry Pi 3B
   cloudflared ──▶ 127.0.0.1:8080  clicker service (FastAPI, also serves the web UI)
                                     ├── SQLite      /var/lib/clicker/clicker.db
                                     ├── GPIO17  ──▶ relay ──▶ PC power-switch pins
                                     └── LAN probe ──▶ PC (is it on?)
```

## Backend (`backend/clicker/`)

| Module | Responsibility |
|---|---|
| `config.py` | Loads `/etc/clicker/config.toml` into a typed `Config`. Unknown keys are an error. |
| `db.py` | SQLite in WAL mode, one connection per thread (sharing one across threads failed under load). Tables: `audit`, `devices`, `pair_codes`, `settings`. |
| `audit.py` | Insert-only activity log: record, cursor paging (`before=<id>`), daily pruning (1 year / 50,000 rows). |
| `relay.py` | Drives GPIO17: capped pulse, one press at a time, 10 s cooldown, pin always left low. |
| `probe.py` | Decides whether the PC is on (TCP 445 → 3389 → ping) every 10 s. After a miss it checks again every 2 s and says off only after three in a row, so one lost ping does not show a running PC as off. Windows blocks all three by default, so the PC needs one firewall rule allowing ping from the Pi (see security.md). |
| `auth.py` | Pair codes, device tokens (stored as SHA-256), the PIN (argon2) and its lockout. |
| `access.py` | Verifies the Cloudflare Access token on every request. |
| `api.py` | HTTP routes, request models, one error shape. |
| `app.py` | Wires it all together; background threads; startup and shutdown. |

Endpoints are plain `def` functions on purpose: a force-off holds the relay for 6 s, and FastAPI
runs `def` endpoints in a thread pool, so one press never blocks status checks.

## HTTP API

All routes are under `/api`. Everything except `/health` and `/pair` needs
`Authorization: Bearer <device token>`. Errors always look like
`{"error": "<code>", "message": "<text>", ...extra}`.

| Route | Body / query | Result |
|---|---|---|
| `GET /health` | | `{ok}` (no auth, used by systemd and deploy checks) |
| `POST /pair` | `{code, deviceName, pin?}` | `{deviceToken, deviceId}` |
| `GET /status` | | `{pc: on/off/unknown, since, busy, cooldownRemaining}` |
| `POST /power/press` | `{pin, force?}` | 500 ms press |
| `POST /power/hold` | `{pin, confirm: true}` | 6 s hold (force off) |
| `GET /audit` | `before, limit ≤ 100, kind = all/power/security/home` | `{items, nextBefore}` |
| `GET /devices` | | list the paired devices |
| `POST /devices/{id}/revoke` | `{pin}` | remove a paired device |
| `POST /pin` | `{currentPin, newPin}` | change the PIN |

| Error code | HTTP | When |
|---|---|---|
| `invalid_request` | 422 | Body or query failed validation (unknown fields are rejected) |
| `device_unauthorized` | 401 | Missing, wrong or revoked device token |
| `pin_invalid` | 401 | Wrong PIN; `remaining` tries included |
| `pin_locked` | 423 | Too many wrong PINs; `retryAfter` seconds |
| `access_denied` | 403 | No valid Cloudflare Access token |
| `pair_code_invalid` / `pin_required` / `pin_format` | 400 | Pairing problems |
| `confirm_required` | 400 | Force off without confirmation |
| `pc_already_on` | 409 | Power on while the PC is on (`force: true` means shut down) |
| `pc_already_off` | 409 | Shut down (`force: true`) while the PC is off |
| `busy` | 409 | Another press is running |
| `cooldown` | 429 | Within 10 s of the last press; `retryAfter` seconds |

## Activity log actions

`service_started`, `pair`, `pair_failed`, `power_press`, `power_hold`, `pin_failed`, `pin_locked`,
`pin_changed`, `device_revoked`, `access_rejected`, plus `pin_change` and `device_revoke` when tried while
the PIN is locked. Each row records the device, the time (UTC),
the IP and country Cloudflare reports, the browser, the result (`ok`, `denied`, `locked`,
`error`) and a short detail such as `pc_already_on` or `cooldown`.

`pc_on` and `pc_off` come from the status check, not from a device: the Pi writes one when the PC
really changes between on and off (off only after three missed checks). Its detail is `not_clicker`
when no press succeeded in the 3 minutes before, which is how a crash, the case button or a shutdown
from Windows shows up. A power cut turns the Pi off too, and its first check after starting is never
logged, so a power cut shows only as `service_started`. Home (`kind=home`) leaves out the
expected ones, because the press itself is already listed; Activity shows them all.
