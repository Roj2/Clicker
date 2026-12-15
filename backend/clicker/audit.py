import sqlite3
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Literal

POWER_ACTIONS = ("power_press", "power_hold")
PC_ACTIONS = ("pc_on", "pc_off")
# A press is "from Clicker" if the PC changes within this time. Windows can take over a minute to
# shut down, and the Pi notices "off" only after three missed checks.
PRESS_WINDOW = timedelta(minutes=3)


@dataclass
class AuditEntry:
    id: int
    at: str
    device_id: str | None
    device_name: str | None
    action: str
    result: str
    ip: str | None
    country: str | None
    user_agent: str | None
    detail: str | None


def record(
    conn: sqlite3.Connection,
    *,
    action: str,
    result: str,
    device_id: str | None = None,
    device_name: str | None = None,
    ip: str | None = None,
    country: str | None = None,
    user_agent: str | None = None,
    detail: str | None = None,
    at: datetime | None = None,
) -> int:
    stamp = (at or datetime.now(timezone.utc)).astimezone(timezone.utc).isoformat()
    cur = conn.execute(
        "INSERT INTO audit(at, device_id, device_name, action, result, ip, country, user_agent, detail)"
        " VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)",
        (stamp, device_id, device_name, action, result, ip, country, user_agent, detail),
    )
    return cur.lastrowid


def page(
    conn: sqlite3.Connection,
    *,
    before: int | None,
    limit: int,
    kind: Literal["all", "power", "security", "home"] = "all",
) -> list[AuditEntry]:
    where, args = [], []
    if before is not None:
        where.append("id < ?")
        args.append(before)
    power = POWER_ACTIONS + PC_ACTIONS
    marks = ",".join("?" * len(power))
    if kind == "power":
        where.append(f"action IN ({marks})")
        args.extend(power)
    elif kind == "security":
        where.append(f"action NOT IN ({marks})")
        args.extend(power)
    elif kind == "home":
        where.append("NOT (action IN (?, ?) AND detail IS NULL)")
        args.extend(PC_ACTIONS)
    sql = "SELECT * FROM audit"
    if where:
        sql += " WHERE " + " AND ".join(where)
    sql += " ORDER BY id DESC LIMIT ?"
    args.append(limit)
    return [AuditEntry(**dict(r)) for r in conn.execute(sql, args)]


def pc_changed(conn: sqlite3.Connection, state: str, at: datetime) -> None:
    since = (at - PRESS_WINDOW).astimezone(timezone.utc).isoformat()
    marks = ",".join("?" * len(POWER_ACTIONS))
    pressed = conn.execute(
        f"SELECT 1 FROM audit WHERE action IN ({marks}) AND result = 'ok' AND at >= ? LIMIT 1",
        (*POWER_ACTIONS, since),
    ).fetchone()
    record(conn, action=f"pc_{state}", result="ok", detail=None if pressed else "not_clicker", at=at)


def prune(conn: sqlite3.Connection, *, now: datetime, max_rows: int = 50_000, max_age_days: int = 365) -> int:
    cutoff = (now - timedelta(days=max_age_days)).astimezone(timezone.utc).isoformat()
    removed = conn.execute("DELETE FROM audit WHERE at < ?", (cutoff,)).rowcount
    removed += conn.execute(
        "DELETE FROM audit WHERE id NOT IN (SELECT id FROM audit ORDER BY id DESC LIMIT ?)", (max_rows,)
    ).rowcount
    return removed
