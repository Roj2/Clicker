from datetime import datetime, timedelta, timezone

import pytest

from clicker import audit
from clicker.db import connect


@pytest.fixture
def conn(tmp_path):
    c = connect(str(tmp_path / "a.db"))
    yield c
    c.close()


def test_record_then_page_newest_first(conn):
    audit.record(conn, action="pair", result="ok", device_name="Phone")
    audit.record(conn, action="power_press", result="ok", device_name="Phone", ip="1.2.3.4", country="PH")
    items = audit.page(conn, before=None, limit=10)
    assert [e.action for e in items] == ["power_press", "pair"]
    assert items[0].ip == "1.2.3.4" and items[0].country == "PH"
    assert items[0].at.endswith("+00:00")


def test_page_before_cursor(conn):
    for _ in range(5):
        audit.record(conn, action="pair", result="ok")
    assert [e.id for e in audit.page(conn, before=4, limit=2)] == [3, 2]


def test_page_kind_filter(conn):
    audit.record(conn, action="power_press", result="ok")
    audit.record(conn, action="pin_failed", result="denied")
    audit.record(conn, action="power_hold", result="ok")
    assert [e.action for e in audit.page(conn, before=None, limit=10, kind="power")] == ["power_hold", "power_press"]
    assert [e.action for e in audit.page(conn, before=None, limit=10, kind="security")] == ["pin_failed"]


def test_prune_by_age(conn):
    now = datetime(2026, 12, 6, tzinfo=timezone.utc)
    old = audit.record(conn, action="pair", result="ok", at=now - timedelta(days=366))
    kept = audit.record(conn, action="pair", result="ok", at=now - timedelta(days=364))
    assert audit.prune(conn, now=now) == 1
    assert [e.id for e in audit.page(conn, before=None, limit=10)] == [kept]
    assert old != kept


def test_prune_by_count(conn):
    now = datetime(2026, 12, 6, tzinfo=timezone.utc)
    ids = [audit.record(conn, action="pair", result="ok", at=now) for _ in range(5)]
    assert audit.prune(conn, now=now, max_rows=3) == 2
    assert [e.id for e in audit.page(conn, before=None, limit=10)] == ids[:1:-1]


def test_audit_has_no_update_path():
    public = {n for n in dir(audit) if not n.startswith("_")}
    assert not {n for n in public if "update" in n or "delete" in n or "edit" in n}


def test_pc_change_after_a_press_is_expected(conn):
    now = datetime(2026, 12, 15, 1, 3, tzinfo=timezone.utc)
    audit.record(conn, action="power_press", result="ok", detail="forced", at=now - timedelta(seconds=40))
    audit.pc_changed(conn, "off", now)
    entry = audit.page(conn, before=None, limit=1)[0]
    assert (entry.action, entry.result, entry.detail, entry.at) == ("pc_off", "ok", None, now.isoformat())


def test_pc_change_without_a_recent_press_is_flagged(conn):
    now = datetime(2026, 12, 13, 2, 0, tzinfo=timezone.utc)
    audit.record(conn, action="power_press", result="ok", at=now - timedelta(minutes=4))
    audit.record(conn, action="power_press", result="denied", at=now - timedelta(seconds=30))
    audit.pc_changed(conn, "off", now)
    audit.pc_changed(conn, "on", now)
    assert [(e.action, e.detail) for e in audit.page(conn, before=None, limit=2)] == [
        ("pc_on", "not_clicker"), ("pc_off", "not_clicker"),
    ]


def test_home_hides_expected_pc_changes(conn):
    audit.record(conn, action="power_press", result="ok")
    audit.record(conn, action="pc_on", result="ok")
    audit.record(conn, action="pc_off", result="ok", detail="not_clicker")
    audit.record(conn, action="pair", result="ok")
    assert [e.action for e in audit.page(conn, before=None, limit=10, kind="home")] == ["pair", "pc_off", "power_press"]
    assert [e.action for e in audit.page(conn, before=None, limit=10, kind="power")] == ["pc_off", "pc_on", "power_press"]
    assert [e.action for e in audit.page(conn, before=None, limit=10, kind="security")] == ["pair"]
