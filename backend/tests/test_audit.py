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
