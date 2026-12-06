import re

import pytest

from clicker.auth import Auth, PairError, PinInvalid, PinLocked
from clicker.db import connect


class Clock:
    def __init__(self):
        self.t = 5000.0

    def __call__(self):
        return self.t


@pytest.fixture
def clock():
    return Clock()


@pytest.fixture
def auth(tmp_path, clock):
    conn = connect(str(tmp_path / "a.db"))
    yield Auth(conn, clock=clock)
    conn.close()


def paired(auth, pin="123456"):
    return auth.redeem_pair_code(auth.create_pair_code(), "Phone", pin)


def test_pair_code_format(auth):
    code = auth.create_pair_code()
    assert re.fullmatch(r"[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}", code)


def test_redeem_returns_token_and_stores_only_hash(auth):
    device_id, token = paired(auth)
    assert len(token) >= 40
    dump = "\n".join(str(tuple(r)) for t in ("devices", "settings", "pair_codes") for r in auth.conn.execute(f"SELECT * FROM {t}"))
    assert token not in dump
    assert auth.device_for_token(token).id == device_id


def test_code_is_case_and_dash_insensitive(auth):
    code = auth.create_pair_code()
    auth.redeem_pair_code(f"{code[:4].lower()}-{code[4:]}", "Phone", "123456")


def test_code_single_use(auth):
    code = auth.create_pair_code()
    auth.redeem_pair_code(code, "Phone", "123456")
    with pytest.raises(PairError) as e:
        auth.redeem_pair_code(code, "Phone 2", None)
    assert e.value.code == "pair_code_invalid"


def test_code_expires_after_600s(auth, clock):
    code = auth.create_pair_code()
    clock.t += 600.1
    with pytest.raises(PairError):
        auth.redeem_pair_code(code, "Phone", "123456")


def test_first_pair_requires_pin_and_keeps_code(auth):
    code = auth.create_pair_code()
    with pytest.raises(PairError) as e:
        auth.redeem_pair_code(code, "Phone", None)
    assert e.value.code == "pin_required"
    auth.redeem_pair_code(code, "Phone", "123456")


def test_first_pair_rejects_bad_pin_format(auth):
    with pytest.raises(PairError) as e:
        auth.redeem_pair_code(auth.create_pair_code(), "Phone", "12ab")
    assert e.value.code == "pin_format"


def test_second_pair_ignores_pin(auth):
    paired(auth)
    auth.redeem_pair_code(auth.create_pair_code(), "Laptop", None)
    assert len(auth.list_devices()) == 2


def test_five_bad_redemptions_burn_open_codes(auth):
    good = auth.create_pair_code()
    for _ in range(5):
        with pytest.raises(PairError):
            auth.redeem_pair_code("ZZZZZZZZ", "x", "123456")
    with pytest.raises(PairError):
        auth.redeem_pair_code(good, "Phone", "123456")


def test_revoked_token_resolves_none(auth):
    device_id, token = paired(auth)
    assert auth.revoke_device(device_id) is True
    assert auth.device_for_token(token) is None
    assert auth.revoke_device(device_id) is False


def test_pin_wrong_counts_down(auth):
    paired(auth)
    with pytest.raises(PinInvalid) as e:
        auth.check_pin("000000")
    assert e.value.remaining == 4
    auth.check_pin("123456")
    with pytest.raises(PinInvalid) as e:
        auth.check_pin("000000")
    assert e.value.remaining == 4


def test_pin_locks_after_5_for_900s(auth, clock):
    paired(auth)
    for _ in range(4):
        with pytest.raises(PinInvalid):
            auth.check_pin("000000")
    with pytest.raises(PinLocked) as e:
        auth.check_pin("000000")
    assert e.value.retry_after == pytest.approx(900)
    assert e.value.just_locked is True
    clock.t += 100
    with pytest.raises(PinLocked) as e:
        auth.check_pin("123456")
    assert e.value.retry_after == pytest.approx(800)
    assert e.value.just_locked is False


def test_pin_unlocks_after_900s(auth, clock):
    paired(auth)
    for _ in range(5):
        with pytest.raises((PinInvalid, PinLocked)):
            auth.check_pin("000000")
    clock.t += 900.1
    auth.check_pin("123456")


def test_change_pin_requires_current(auth):
    paired(auth)
    with pytest.raises(PinInvalid):
        auth.change_pin("000000", "654321")
    auth.change_pin("123456", "654321")
    auth.check_pin("654321")


def test_restart_clears_open_codes(auth):
    code = auth.create_pair_code()
    auth.clear_pair_codes()
    with pytest.raises(PairError):
        auth.redeem_pair_code(code, "Phone", "123456")


def test_pin_hash_uses_pi_friendly_owasp_params(auth):
    paired(auth)
    stored = auth.conn.execute("SELECT value FROM settings WHERE key='pin_hash'").fetchone()["value"]
    assert "m=19456,t=2,p=1" in stored


def test_old_default_hash_is_upgraded_on_correct_pin(auth):
    from argon2 import PasswordHasher
    from clicker.db import set_setting

    paired(auth)
    set_setting(auth.conn, "pin_hash", PasswordHasher().hash("123456"))
    auth.check_pin("123456")
    stored = auth.conn.execute("SELECT value FROM settings WHERE key='pin_hash'").fetchone()["value"]
    assert "m=19456,t=2,p=1" in stored


def test_last_seen_written_at_most_once_a_minute(auth):
    _, token = paired(auth)
    auth.device_for_token(token)
    first = auth.conn.execute("SELECT last_seen_at FROM devices").fetchone()[0]
    auth.device_for_token(token)
    assert auth.conn.execute("SELECT last_seen_at FROM devices").fetchone()[0] == first


@pytest.mark.parametrize("pin", ["123456\n", "١٢٣٤٥٦", "12345", "1234567", ""])
def test_set_pin_takes_exactly_six_plain_digits(auth, pin):
    with pytest.raises(PairError) as e:
        auth.set_pin(pin)
    assert e.value.code == "pin_format"
