import socket
import subprocess
import sys
import logging
import threading
from datetime import datetime, timezone
from typing import Callable, Literal

State = Literal["on", "off", "unknown"]

log = logging.getLogger("clicker")


def _tcp_connect(ip: str, port: int, timeout: float) -> bool:
    try:
        with socket.create_connection((ip, port), timeout=timeout):
            return True
    except OSError:
        return False


def _icmp_ping(ip: str, timeout: float) -> bool:
    if sys.platform == "win32":
        args = ["ping", "-n", "1", "-w", str(int(timeout * 1000)), ip]
    else:
        args = ["ping", "-c", "1", "-W", str(max(1, int(timeout))), ip]
    try:
        return subprocess.run(args, capture_output=True, timeout=timeout + 2).returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        return False


def probe_once(
    ip: str | None,
    *,
    connect=_tcp_connect,
    ping=_icmp_ping,
    ports=(445, 3389),
    timeout: float = 1.0,
) -> State:
    if not ip:
        return "unknown"
    # TCP first: Windows' firewall drops ping by default, but SMB/RDP usually answer on a LAN.
    if any(connect(ip, port, timeout) for port in ports):
        return "on"
    return "on" if ping(ip, timeout) else "off"


class StatusTracker:
    def __init__(
        self,
        probe: Callable[[], State],
        clock=lambda: datetime.now(timezone.utc),
        off_after: int = 1,
        on_change: Callable[[State, datetime], None] | None = None,
    ):
        self._probe = probe
        self._on_change = on_change
        self._clock = clock
        self._lock = threading.Lock()
        self._state: State = "unknown"
        self._since: str | None = None
        self._off_after = off_after
        self._misses = 0

    @property
    def confirming_off(self) -> bool:
        return self._misses > 0

    def refresh(self) -> None:
        state = self._probe()
        with self._lock:
            # A single lost ping on Wi-Fi must not show a running PC as off: "Power on" would then
            # press the button and shut it down.
            if state == "off" and self._state == "on":
                self._misses += 1
                if self._misses < self._off_after:
                    return
            self._misses = 0
            if state == self._state and self._since is not None:
                return
            # Only on <-> off counts: the first check after a restart and a spell without a PC
            # address would otherwise log the PC turning on or off when nothing happened.
            changed = {state, self._state} == {"on", "off"}
            now = self._clock()
            self._state = state
            self._since = now.isoformat()
        if changed and self._on_change:
            try:
                self._on_change(state, now)
            except Exception:
                log.exception("could not log the PC turning %s", state)

    def snapshot(self) -> dict:
        with self._lock:
            return {"pc": self._state, "since": self._since}


def run_forever(tracker: StatusTracker, stop: threading.Event, interval_s: float = 10, confirm_s: float = 2) -> None:
    while not stop.is_set():
        try:
            tracker.refresh()
        except Exception:
            pass
        stop.wait(confirm_s if tracker.confirming_off else interval_s)
