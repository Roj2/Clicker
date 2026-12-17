# Local development

The whole system runs on a Windows or Linux PC without a Raspberry Pi. In **simulation mode** the
relay is a mock GPIO pin and the PC is simulated, so every flow (pairing, power on, force off,
lockouts) can be exercised and tested before anything is installed on the Pi.

## Backend

Needs Python 3.11 or newer (on Windows: `py -3.12`).

```bash
cd backend
py -3.12 -m venv .venv            # Linux/macOS: python3 -m venv .venv
.venv/Scripts/python -m pip install -e ".[dev]"   # Linux/macOS: .venv/bin/...
.venv/Scripts/python -m pytest -q
```

## Frontend

Needs Node.js 24 or newer (`.nvmrc` pins the major version).

```bash
cd frontend
npm install
npm test
npm run dev        # http://127.0.0.1:5173, proxies /api to the backend on 8080
```

## Run in simulation mode

```bash
cd backend
CLICKER_SIM=1 CLICKER_DB=clicker-sim.db \
  .venv/Scripts/python -m uvicorn clicker.app:factory --factory --port 8080
```

| Variable | Meaning |
|---|---|
| `CLICKER_SIM=1` | Mock relay + simulated PC; adds the `/api/sim/*` routes. Never set on the Pi. |
| `CLICKER_DB` | SQLite file to use (simulation only; the Pi uses `db_path` from its config). |
| `CLICKER_STATIC` | Folder with the built web UI (`frontend/dist`) to serve at `/`. |
| `CLICKER_CONFIG` | Config file path (default `/etc/clicker/config.toml`). |

Get a pair code for the simulated service (the CLI needs a config file pointing at the same
database):

```bash
echo 'db_path = "clicker-sim.db"' > sim.toml
.venv/Scripts/clicker --config sim.toml pair
```

### The simulated PC

It behaves like a Windows desktop: a short press while off boots it after 8 s, a short press while
on shuts it down after 5 s, and a hold of 4 s or more forces it off at once. Status is refreshed
every second in simulation (every 10 s on the Pi).

Simulation-only routes (they return 404 outside simulation mode):

| Route | Use |
|---|---|
| `POST /api/sim/pc` `{state?: "on"/"off", reachable?: bool, bootS?: number}` | Set the PC state, make it unreachable (status `unknown`), or slow its boot |
| `GET /api/sim/pulses` | Every press the relay made: `[{ms, at}]` |
| `POST /api/sim/reset` | PC off, reachable, 8 s boot, press history cleared |

## End-to-end QA

`qa/` holds a Playwright runner (pinned to 1.65.0 — the same version as the other projects, so no
new browser download) that starts its own simulation backend on port 8090 with a throwaway
database, serves the built UI, and drives the full flow at phone size. The whole `qa/` folder
(runner, screenshots, `report.md`) is local only and gitignored.

```bash
cd frontend && npm run build
cd ../qa && npm install && node qa-clicker-e2e.js
```

## Continuous integration

`.github/workflows/test.yml` runs on pull requests and on pushes to `master` (documentation-only
changes are skipped): backend tests on Python 3.11 and 3.13, frontend lint, tests and build on
Node 24, ShellCheck on the scripts, and a check for known vulnerabilities in the Python, npm and
Rust (the Android app's) dependencies. It
uses no secrets and never touches the Pi; deploying stays a manual `scripts/deploy.sh`.
