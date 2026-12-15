import logging
import os
import threading
import time
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from . import audit
from .access import AccessDenied, AccessVerifier
from .api import AppError, request_ctx, router
from .auth import Auth
from .config import Config, load_config
from .db import connect, get_setting
from .probe import StatusTracker, probe_once, run_forever

log = logging.getLogger("clicker")

SECURITY_HEADERS = {
    # style-src needs 'unsafe-inline' for React style attributes (the hold-to-confirm bar).
    "Content-Security-Policy": (
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; "
        "connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'"
    ),
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
}


def _prune_daily(conn, stop: threading.Event) -> None:
    while not stop.is_set():
        try:
            audit.prune(conn, now=datetime.now(timezone.utc))
        except Exception:
            log.exception("audit prune failed")
        stop.wait(86400)


def current_pc_ip(conn, config: Config) -> str | None:
    return get_setting(conn, "pc_ip") or config.pc_ip


def create_app(config: Config, *, relay=None, tracker=None, clock=time.monotonic, access_verifier=None) -> FastAPI:
    conn = connect(config.db_path)
    sim_pc, pulses = None, []
    if config.sim:
        from gpiozero.pins.mock import MockFactory

        from .relay import Relay
        from .sim import SimulatedPc, record_pulse

        sim_pc = SimulatedPc(clock=clock)
        relay = relay or Relay(
            config.gpio_pin, max_ms=config.max_ms, cooldown_s=config.cooldown_s, clock=clock,
            pin_factory=MockFactory(), on_pulse=record_pulse(pulses, sim_pc),
        )
        tracker = tracker or StatusTracker(sim_pc.state, on_change=lambda state, at: audit.pc_changed(conn, state, at))
    if relay is None:
        from .relay import Relay

        relay = Relay(config.gpio_pin, max_ms=config.max_ms, cooldown_s=config.cooldown_s, clock=clock)
    if tracker is None:
        tracker = StatusTracker(
            lambda: probe_once(current_pc_ip(conn, config)),
            off_after=3,
            on_change=lambda state, at: audit.pc_changed(conn, state, at),
        )
    probe_interval = 1 if config.sim else 10
    if access_verifier is None and config.access_enabled:
        access_verifier = AccessVerifier(config.access_team_domain, config.access_aud)

    stop = threading.Event()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        app.state.auth.clear_pair_codes()
        threading.Thread(target=run_forever, args=(tracker, stop, probe_interval), daemon=True, name="probe").start()
        threading.Thread(target=_prune_daily, args=(conn, stop), daemon=True, name="prune").start()
        audit.record(conn, action="service_started", result="ok")
        try:
            yield
        finally:
            stop.set()
            relay.close()

    app = FastAPI(title="Clicker", docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
    app.state.config = config
    app.state.conn = conn
    app.state.auth = Auth(conn, clock=clock)
    app.state.relay = relay
    app.state.tracker = tracker

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers.update(SECURITY_HEADERS)
        return response

    @app.middleware("http")
    async def cloudflare_access(request: Request, call_next):
        if access_verifier is not None and request.url.path != "/api/health":
            try:
                # Off the event loop: fetching Cloudflare's signing keys is a blocking HTTP call.
                await run_in_threadpool(access_verifier.verify, request.headers.get("cf-access-jwt-assertion"))
            except AccessDenied:
                ctx = request_ctx(request)
                audit.record(conn, action="access_rejected", result="denied", ip=ctx.ip, country=ctx.country,
                             user_agent=ctx.user_agent, detail=request.url.path[:100])
                return JSONResponse(status_code=403, content={"error": "access_denied", "message": "Not allowed."})
        return await call_next(request)

    @app.exception_handler(AppError)
    async def app_error(request: Request, exc: AppError):
        return JSONResponse(status_code=exc.status, content={"error": exc.code, "message": exc.message, **exc.extra})

    @app.exception_handler(RequestValidationError)
    async def invalid(request: Request, exc: RequestValidationError):
        return JSONResponse(status_code=422, content={"error": "invalid_request", "message": "The request was not valid."})

    @app.exception_handler(Exception)
    async def unhandled(request: Request, exc: Exception):
        log.exception("unhandled error on %s", request.url.path)
        return JSONResponse(status_code=500, content={"error": "internal_error", "message": "Something went wrong."})

    @app.exception_handler(StarletteHTTPException)
    async def http_error(request: Request, exc: StarletteHTTPException):
        code = "not_found" if exc.status_code == 404 else "http_error"
        return JSONResponse(status_code=exc.status_code, content={"error": code, "message": str(exc.detail)})

    app.include_router(router)
    if sim_pc is not None:
        from .sim import sim_router

        app.include_router(sim_router(sim_pc, pulses))
        app.state.sim_pc = sim_pc
    if config.static_dir:
        _mount_spa(app, config.static_dir)
    return app


def _mount_spa(app: FastAPI, static_dir: str) -> None:
    root = os.path.realpath(static_dir)
    index = os.path.join(root, "index.html")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        if path.startswith("api/"):
            raise StarletteHTTPException(404, "Not found")
        target = os.path.realpath(os.path.join(root, path))
        # realpath + prefix check keeps "../" paths from escaping the build folder.
        if target.startswith(root + os.sep) and os.path.isfile(target):
            # Vite puts a content hash in every file name under assets/, so they never change.
            immutable = path.startswith("assets/")
            return FileResponse(target, headers={"Cache-Control": "public, max-age=31536000, immutable"} if immutable else None)
        return FileResponse(index, headers={"Cache-Control": "no-cache"})


def factory() -> FastAPI:
    """Entry point for `uvicorn clicker.app:factory --factory`."""
    path = os.environ.get("CLICKER_CONFIG", "/etc/clicker/config.toml")
    if os.environ.get("CLICKER_SIM") == "1" and not os.path.exists(path):
        config = Config(
            db_path=os.environ.get("CLICKER_DB", "clicker-sim.db"),
            static_dir=os.environ.get("CLICKER_STATIC"),
            sim=True,
        )
    else:
        config = load_config(path)
        config.sim = config.sim or os.environ.get("CLICKER_SIM") == "1"
    logging.basicConfig(level=logging.INFO)
    return create_app(config)
