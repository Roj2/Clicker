import threading
import time
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict, Field

LONG_PRESS_MS = 4000


class SimulatedPc:
    """A stand-in for the real PC, so the whole system can run and be tested without a Pi.

    Behaves like a Windows desktop: a short press while off boots it, a short press while on
    shuts it down after a delay (Windows' default power-button action), a long press forces it
    off at once. Presses while it is already booting or shutting down are ignored.
    """

    def __init__(self, clock=time.monotonic, boot_s: float = 8, shutdown_s: float = 5):
        self._clock = clock
        self.boot_s = boot_s
        self.shutdown_s = shutdown_s
        self.reachable = True
        self._state: Literal["on", "off"] = "off"
        self._pending: tuple[str, float] | None = None
        self._lock = threading.Lock()

    def _settle(self) -> None:
        if self._pending and self._clock() >= self._pending[1]:
            self._state = self._pending[0]
            self._pending = None

    def state(self) -> Literal["on", "off", "unknown"]:
        with self._lock:
            self._settle()
            return self._state if self.reachable else "unknown"

    def set(self, state: Literal["on", "off"]) -> None:
        with self._lock:
            self._state, self._pending = state, None

    def on_pulse(self, ms: int) -> None:
        with self._lock:
            self._settle()
            if ms >= LONG_PRESS_MS:
                if self._state == "on":
                    self._state, self._pending = "off", None
                return
            if self._pending:
                return
            if self._state == "off":
                self._pending = ("on", self._clock() + self.boot_s)
            else:
                self._pending = ("off", self._clock() + self.shutdown_s)


class SimPcIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    state: Literal["on", "off"] | None = None
    reachable: bool | None = None
    bootS: float | None = Field(default=None, ge=0, le=3600)


def sim_router(pc: SimulatedPc, pulses: list[dict]) -> APIRouter:
    r = APIRouter(prefix="/api/sim")

    @r.post("/pc")
    def set_pc(body: SimPcIn, request: Request):
        if body.state is not None:
            pc.set(body.state)
        if body.reachable is not None:
            pc.reachable = body.reachable
        if body.bootS is not None:
            pc.boot_s = body.bootS
        request.app.state.tracker.refresh()
        return {"pc": pc.state(), "reachable": pc.reachable, "bootS": pc.boot_s}

    @r.get("/pulses")
    def get_pulses():
        return pulses

    @r.post("/reset")
    def reset(request: Request):
        pc.set("off")
        pc.reachable, pc.boot_s = True, 8
        pulses.clear()
        request.app.state.tracker.refresh()
        return {"ok": True}

    return r


def record_pulse(pulses: list[dict], pc: SimulatedPc):
    def on_pulse(ms: int) -> None:
        pulses.append({"ms": ms, "at": datetime.now(timezone.utc).isoformat()})
        pc.on_pulse(ms)

    return on_pulse
