from datetime import datetime, timedelta, timezone

from clicker.probe import StatusTracker, probe_once


def test_no_ip_is_unknown():
    assert probe_once(None, connect=lambda *a: True, ping=lambda *a: True) == "unknown"


def test_tcp_445_open_is_on():
    tried = []
    assert probe_once("10.0.0.5", connect=lambda ip, port, t: tried.append(port) or True, ping=lambda *a: False) == "on"
    assert tried == [445]


def test_falls_back_to_3389_then_ping():
    tried = []
    state = probe_once(
        "10.0.0.5",
        connect=lambda ip, port, t: tried.append(port) or False,
        ping=lambda ip, t: tried.append("ping") or True,
    )
    assert state == "on" and tried == [445, 3389, "ping"]


def test_all_fail_is_off():
    assert probe_once("10.0.0.5", connect=lambda *a: False, ping=lambda *a: False) == "off"


class Clock:
    def __init__(self):
        self.t = datetime(2026, 12, 6, tzinfo=timezone.utc)

    def __call__(self):
        return self.t


def test_starts_unknown_before_first_refresh():
    assert StatusTracker(lambda: "on", clock=Clock()).snapshot() == {"pc": "unknown", "since": None}


def test_since_only_changes_on_transition():
    clock, states = Clock(), iter(["off", "off", "on"])
    tr = StatusTracker(lambda: next(states), clock=clock)
    tr.refresh()
    first = tr.snapshot()["since"]
    clock.t += timedelta(seconds=10)
    tr.refresh()
    assert tr.snapshot() == {"pc": "off", "since": first}
    clock.t += timedelta(seconds=10)
    tr.refresh()
    assert tr.snapshot() == {"pc": "on", "since": clock.t.isoformat()}
