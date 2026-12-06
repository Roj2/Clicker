import threading
import time
from typing import Callable

from gpiozero import DigitalOutputDevice


class RelayBusy(Exception):
    pass


class RelayCooldown(Exception):
    def __init__(self, retry_after: float):
        super().__init__(f"cooldown, retry in {retry_after:.1f}s")
        self.retry_after = retry_after


class Relay:
    def __init__(
        self,
        pin: int,
        *,
        max_ms: int,
        cooldown_s: float,
        clock: Callable[[], float] = time.monotonic,
        sleep: Callable[[float], None] = time.sleep,
        pin_factory=None,
        on_pulse: Callable[[int], None] | None = None,
    ):
        self._device = DigitalOutputDevice(pin, active_high=True, initial_value=False, pin_factory=pin_factory)
        self._max_ms = max_ms
        self._cooldown_s = cooldown_s
        self._clock = clock
        self._sleep = sleep
        self._on_pulse = on_pulse
        self._lock = threading.Lock()
        self._ready_at = float("-inf")
        self.busy = False

    def cooldown_remaining(self) -> float:
        return max(0.0, self._ready_at - self._clock())

    def pulse(self, ms: int) -> None:
        if ms <= 0 or ms > self._max_ms:
            raise ValueError(f"pulse must be 1..{self._max_ms} ms, got {ms}")
        if not self._lock.acquire(blocking=False):
            raise RelayBusy()
        try:
            remaining = self.cooldown_remaining()
            if remaining > 0:
                raise RelayCooldown(remaining)
            self.busy = True
            try:
                self._device.on()
                self._sleep(ms / 1000)
            finally:
                self._device.off()
                self.busy = False
                # Cooldown starts when the press ends, so a long hold can't be followed
                # by an immediate short press that would turn the PC straight back on.
                self._ready_at = self._clock() + self._cooldown_s
            if self._on_pulse:
                self._on_pulse(ms)
        finally:
            self._lock.release()

    def close(self) -> None:
        try:
            self._device.off()
        finally:
            self._device.close()
