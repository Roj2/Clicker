from datetime import datetime, timedelta, timezone

from clicker.probe import StatusTracker, probe_once, run_forever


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


def test_one_missed_check_does_not_turn_an_on_pc_off():
    states = iter(["on", "off", "off", "on", "off", "off", "off"])
    tr = StatusTracker(lambda: next(states), clock=Clock(), off_after=3)
    seen = []
    for _ in range(7):
        tr.refresh()
        seen.append((tr.snapshot()["pc"], tr.confirming_off))
    assert seen == [
        ("on", False), ("on", True), ("on", True),
        ("on", False), ("on", True), ("on", True), ("off", False),
    ]


def test_first_check_can_say_off_straight_away():
    tr = StatusTracker(lambda: "off", clock=Clock(), off_after=3)
    tr.refresh()
    assert tr.snapshot()["pc"] == "off"


def test_checks_again_sooner_while_confirming_off():
    states, waits = iter(["on", "off", "off", "off"]), []

    class Stop:
        def is_set(self):
            return len(waits) == 4

        def wait(self, seconds):
            waits.append(seconds)

    run_forever(StatusTracker(lambda: next(states), off_after=3), Stop(), interval_s=10, confirm_s=2)
    assert waits == [10, 2, 2, 10]


def test_reports_only_real_changes_between_on_and_off():
    clock = Clock()
    states = iter(["on", "on", "off", "off", "off", "unknown", "off", "on"])
    changes = []
    tr = StatusTracker(lambda: next(states), clock=clock, off_after=3, on_change=lambda s, at: changes.append((s, at)))
    for _ in range(8):
        clock.t += timedelta(seconds=10)
        tr.refresh()
    # The first check after a restart is not a change, a lost ping is not "off", and an unknown
    # spell (no PC address) neither starts nor ends one.
    assert changes == [("off", datetime(2026, 12, 6, 0, 0, 50, tzinfo=timezone.utc)),
                       ("on", datetime(2026, 12, 6, 0, 1, 20, tzinfo=timezone.utc))]


def test_a_failing_report_does_not_stop_the_tracker():
    states = iter(["off", "on"])

    def boom(state, at):
        raise RuntimeError("database locked")

    tr = StatusTracker(lambda: next(states), clock=Clock(), on_change=boom)
    tr.refresh()
    tr.refresh()
    assert tr.snapshot()["pc"] == "on"
