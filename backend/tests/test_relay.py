import threading

import pytest
from gpiozero.pins.mock import MockFactory

from clicker.relay import Relay, RelayBusy, RelayCooldown


class FakeClock:
    def __init__(self):
        self.t = 1000.0

    def __call__(self):
        return self.t


@pytest.fixture
def factory():
    return MockFactory()


def make(factory, clock, sleep, **kw):
    return Relay(17, max_ms=8000, cooldown_s=10, clock=clock, sleep=sleep, pin_factory=factory, **kw)


def pin_state(factory):
    return factory.pin(17).state


def test_pin_low_after_construction(factory):
    r = make(factory, FakeClock(), lambda s: None)
    assert pin_state(factory) == 0
    r.close()


def test_pulse_goes_high_for_duration_then_low(factory):
    seen = []
    r = make(factory, FakeClock(), lambda s: seen.append((s, pin_state(factory))))
    r.pulse(500)
    assert seen == [(0.5, 1)]
    assert pin_state(factory) == 0
    r.close()


def test_rejects_over_max(factory):
    seen = []
    r = make(factory, FakeClock(), lambda s: seen.append(pin_state(factory)))
    with pytest.raises(ValueError):
        r.pulse(8001)
    with pytest.raises(ValueError):
        r.pulse(0)
    assert seen == [] and pin_state(factory) == 0
    r.close()


def test_second_pulse_during_cooldown_raises(factory):
    clock = FakeClock()
    r = make(factory, clock, lambda s: None)
    r.pulse(500)
    clock.t += 3
    with pytest.raises(RelayCooldown) as e:
        r.pulse(500)
    assert e.value.retry_after == pytest.approx(7)
    assert r.cooldown_remaining() == pytest.approx(7)
    r.close()


def test_cooldown_uses_injected_monotonic_clock(factory):
    clock = FakeClock()
    r = make(factory, clock, lambda s: None)
    r.pulse(500)
    clock.t += 10.01
    r.pulse(500)
    r.close()


def test_concurrent_pulse_raises_busy(factory):
    highs, errors = [], []
    r = None

    def sleep(s):
        highs.append(pin_state(factory))
        t = threading.Thread(target=lambda: _try(r, errors))
        t.start()
        t.join()

    r = make(factory, FakeClock(), sleep)
    r.pulse(500)
    assert highs == [1]
    assert len(errors) == 1 and isinstance(errors[0], RelayBusy)
    r.close()


def _try(r, errors):
    try:
        r.pulse(500)
    except Exception as e:
        errors.append(e)


def test_pin_low_when_sleep_raises(factory):
    def boom(s):
        raise KeyboardInterrupt

    r = make(factory, FakeClock(), boom)
    with pytest.raises(KeyboardInterrupt):
        r.pulse(500)
    assert pin_state(factory) == 0
    assert r.busy is False
    r.close()


def test_close_forces_low(factory):
    r = make(factory, FakeClock(), lambda s: None)
    r._device.on()
    r.close()
    assert pin_state(factory) == 0


def test_on_pulse_callback_gets_duration(factory):
    got = []
    r = make(factory, FakeClock(), lambda s: None, on_pulse=got.append)
    r.pulse(6000)
    assert got == [6000]
    r.close()
