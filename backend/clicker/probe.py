import socket
import subprocess
import sys
import threading
from datetime import datetime, timezone
from typing import Callable, Literal

State = Literal["on", "off", "unknown"]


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
    def __init__(self, probe: Callable[[], State], clock=lambda: datetime.now(timezone.utc)):
        self._probe = probe
        self._clock = clock
        self._lock = threading.Lock()
        self._state: State = "unknown"
        self._since: str | None = None

    def refresh(self) -> None:
        state = self._probe()
        with self._lock:
            if state != self._state or self._since is None:
                self._state = state
                self._since = self._clock().isoformat()

    def snapshot(self) -> dict:
        with self._lock:
            return {"pc": self._state, "since": self._since}


def run_forever(tracker: StatusTracker, stop: threading.Event, interval_s: float = 10) -> None:
    while not stop.is_set():
        try:
            tracker.refresh()
        except Exception:
            pass
        stop.wait(interval_s)
