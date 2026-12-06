import threading

from clicker import audit
from clicker.auth import Auth
from clicker.db import connect


def test_concurrent_requests_share_the_database_safely(tmp_path):
    conn = connect(str(tmp_path / "t.db"))
    auth = Auth(conn)
    _, token = auth.redeem_pair_code(auth.create_pair_code(), "Phone", "123456")
    errors, misses = [], []

    def worker():
        try:
            for _ in range(300):
                if auth.device_for_token(token) is None:
                    misses.append(1)
                audit.record(conn, action="power_press", result="ok")
                audit.page(conn, before=None, limit=5)
        except Exception as e:
            errors.append(repr(e))

    threads = [threading.Thread(target=worker) for _ in range(8)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    assert errors == []
    assert misses == []
    assert len(audit.page(conn, before=None, limit=10_000)) == 8 * 300
