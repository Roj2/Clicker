import hashlib
import re
import secrets
import sqlite3
import threading
import time
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

from .db import get_setting, set_setting

CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"
CODE_TTL_S = 600
MAX_PAIR_FAILURES = 5
MAX_PIN_FAILURES = 5
PIN_LOCK_S = 900
PIN_RE = re.compile(r"[0-9]{6}")
LAST_SEEN_EVERY = timedelta(minutes=1)


class PairError(Exception):
    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


class PinInvalid(Exception):
    def __init__(self, remaining: int):
        super().__init__(f"wrong PIN, {remaining} tries left")
        self.remaining = remaining


class PinLocked(Exception):
    def __init__(self, retry_after: float, just_locked: bool = False):
        super().__init__(f"PIN locked for {retry_after:.0f}s")
        self.retry_after = retry_after
        self.just_locked = just_locked


@dataclass
class Device:
    id: str
    name: str
    created_at: str
    last_seen_at: str | None


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


class Auth:
    """Pairing, device tokens and the PIN.

    Failure counters and the PIN lock live in memory on purpose: they are measured on the
    monotonic clock, which restarts at every boot, so persisting them would be meaningless.
    A restart therefore clears a lockout; the restart itself is visible in the audit log.
    """

    def __init__(self, conn: sqlite3.Connection, *, clock=time.monotonic):
        self.conn = conn
        self._clock = clock
        self._lock = threading.Lock()
        # OWASP's minimum argon2id profile. The library default (64 MiB, 3 passes) took 1.1 s per
        # check on the Pi 3; this takes ~0.75 s and a third of the memory.
        self._hasher = PasswordHasher(time_cost=2, memory_cost=19456, parallelism=1)
        self._pair_failures = 0
        self._pin_failures = 0
        self._pin_locked_until = float("-inf")

    def create_pair_code(self) -> str:
        code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(8))
        self.conn.execute("INSERT INTO pair_codes(code, expires_mono) VALUES(?, ?)", (code, self._clock() + CODE_TTL_S))
        return code

    def clear_pair_codes(self) -> None:
        self.conn.execute("DELETE FROM pair_codes")

    def has_pin(self) -> bool:
        return get_setting(self.conn, "pin_hash") is not None

    def redeem_pair_code(self, code: str, device_name: str, pin: str | None) -> tuple[str, str]:
        normalized = re.sub(r"[\s-]", "", code or "").upper()
        name = (device_name or "").strip()[:40] or "Device"
        with self._lock:
            row = self.conn.execute("SELECT expires_mono FROM pair_codes WHERE code = ?", (normalized,)).fetchone()
            if row is None or row["expires_mono"] < self._clock():
                self._pair_failures += 1
                if self._pair_failures >= MAX_PAIR_FAILURES:
                    self.clear_pair_codes()
                    self._pair_failures = 0
                raise PairError("pair_code_invalid")
            if not self.has_pin():
                if pin is None:
                    raise PairError("pin_required")
                if not PIN_RE.fullmatch(pin):
                    raise PairError("pin_format")
                set_setting(self.conn, "pin_hash", self._hasher.hash(pin))
            self.conn.execute("DELETE FROM pair_codes WHERE code = ?", (normalized,))
            self._pair_failures = 0
            device_id, token = str(uuid.uuid4()), secrets.token_urlsafe(32)
            self.conn.execute(
                "INSERT INTO devices(id, name, token_hash, created_at) VALUES(?, ?, ?, ?)",
                (device_id, name, _hash_token(token), _now()),
            )
            return device_id, token

    def device_for_token(self, token: str | None) -> Device | None:
        if not token:
            return None
        h = _hash_token(token)
        row = self.conn.execute("SELECT id, name, created_at, last_seen_at FROM devices WHERE token_hash = ?", (h,)).fetchone()
        if row is None:
            return None
        device = Device(**dict(row))
        # The UI polls every few seconds; writing on every request would wear the SD card.
        now = datetime.now(timezone.utc)
        if not device.last_seen_at or now - datetime.fromisoformat(device.last_seen_at) >= LAST_SEEN_EVERY:
            self.conn.execute("UPDATE devices SET last_seen_at = ? WHERE id = ?", (now.isoformat(), device.id))
        return device

    def list_devices(self) -> list[Device]:
        rows = self.conn.execute("SELECT id, name, created_at, last_seen_at FROM devices ORDER BY created_at")
        return [Device(**dict(r)) for r in rows]

    def revoke_device(self, device_id: str) -> bool:
        return self.conn.execute("DELETE FROM devices WHERE id = ?", (device_id,)).rowcount > 0

    def check_pin(self, pin: str | None) -> None:
        with self._lock:
            remaining_lock = self._pin_locked_until - self._clock()
            if remaining_lock > 0:
                raise PinLocked(remaining_lock)
            stored = get_setting(self.conn, "pin_hash")
            try:
                ok = stored is not None and self._hasher.verify(stored, pin or "")
            except VerifyMismatchError:
                ok = False
            if ok:
                self._pin_failures = 0
                if self._hasher.check_needs_rehash(stored):
                    set_setting(self.conn, "pin_hash", self._hasher.hash(pin))
                return
            self._pin_failures += 1
            if self._pin_failures >= MAX_PIN_FAILURES:
                self._pin_failures = 0
                self._pin_locked_until = self._clock() + PIN_LOCK_S
                raise PinLocked(PIN_LOCK_S, just_locked=True)
            raise PinInvalid(MAX_PIN_FAILURES - self._pin_failures)

    def set_pin(self, new_pin: str) -> None:
        if not PIN_RE.fullmatch(new_pin or ""):
            raise PairError("pin_format")
        set_setting(self.conn, "pin_hash", self._hasher.hash(new_pin))

    def change_pin(self, current: str, new: str) -> None:
        self.check_pin(current)
        self.set_pin(new)
