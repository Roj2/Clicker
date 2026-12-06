import pytest
from fastapi.testclient import TestClient

from clicker.app import create_app
from clicker.config import Config
from clicker.sim import SimulatedPc


class Clock:
    def __init__(self):
        self.t = 100.0

    def __call__(self):
        return self.t


def test_press_while_off_boots_after_boot_s():
    c = Clock()
    pc = SimulatedPc(clock=c, boot_s=8)
    pc.on_pulse(500)
    c.t += 7.9
    assert pc.state() == "off"
    c.t += 0.2
    assert pc.state() == "on"


def test_press_while_on_shuts_down():
    c = Clock()
    pc = SimulatedPc(clock=c, shutdown_s=5)
    pc.set("on")
    pc.on_pulse(500)
    assert pc.state() == "on"
    c.t += 5.1
    assert pc.state() == "off"


def test_hold_forces_off():
    pc = SimulatedPc(clock=Clock())
    pc.set("on")
    pc.on_pulse(6000)
    assert pc.state() == "off"


def test_unreachable_is_unknown():
    pc = SimulatedPc(clock=Clock())
    pc.reachable = False
    assert pc.state() == "unknown"


def test_sim_routes_404_when_not_sim(client):
    assert client.get("/api/sim/pulses").status_code == 404


@pytest.fixture
def sim_client(tmp_path):
    app = create_app(Config(db_path=str(tmp_path / "s.db"), sim=True))
    with TestClient(app) as c:
        yield c, app


def test_pulses_recorded_from_mock_pin(sim_client):
    c, app = sim_client
    app.state.relay._sleep = lambda s: None
    auth = app.state.auth
    _, token = auth.redeem_pair_code(auth.create_pair_code(), "P", "123456")
    r = c.post("/api/power/press", headers={"Authorization": f"Bearer {token}"}, json={"pin": "123456"})
    assert r.status_code == 200
    assert [p["ms"] for p in c.get("/api/sim/pulses").json()] == [500]
    assert c.post("/api/sim/pc", json={"state": "on", "reachable": True, "bootS": 2}).status_code == 200
    app.state.tracker.refresh()
    assert app.state.tracker.snapshot()["pc"] == "on"
    c.post("/api/sim/reset")
    assert c.get("/api/sim/pulses").json() == []


def test_spa_fallback_serves_index(tmp_path):
    static = tmp_path / "dist"
    (static / "assets").mkdir(parents=True)
    (static / "index.html").write_text("<!doctype html><title>Clicker</title>")
    (static / "assets" / "app.js").write_text("console.log(1)")
    app = create_app(Config(db_path=str(tmp_path / "s.db"), sim=True, static_dir=str(static)))
    with TestClient(app) as c:
        assert "Clicker" in c.get("/activity").text
        assert c.get("/assets/app.js").text == "console.log(1)"
        r = c.get("/api/nope")
        assert r.status_code == 404 and r.json()["error"] == "not_found"


def test_security_headers_on_ui_and_api(tmp_path):
    static = tmp_path / "dist"
    static.mkdir()
    (static / "index.html").write_text("<!doctype html>")
    app = create_app(Config(db_path=str(tmp_path / "s.db"), sim=True, static_dir=str(static)))
    with TestClient(app) as c:
        for path in ("/", "/api/health"):
            h = c.get(path).headers
            assert "frame-ancestors 'none'" in h["content-security-policy"], path
            assert "script-src 'self'" in h["content-security-policy"], path
            assert h["x-content-type-options"] == "nosniff"
            assert h["x-frame-options"] == "DENY"
            assert h["referrer-policy"] == "no-referrer"


def test_hashed_assets_are_cached_for_a_year_but_index_is_not(tmp_path):
    static = tmp_path / "dist"
    (static / "assets").mkdir(parents=True)
    (static / "index.html").write_text("<!doctype html>")
    (static / "assets" / "index-AbC123.js").write_text("x")
    app = create_app(Config(db_path=str(tmp_path / "s.db"), sim=True, static_dir=str(static)))
    with TestClient(app) as c:
        assert "immutable" in c.get("/assets/index-AbC123.js").headers["cache-control"]
        assert c.get("/").headers["cache-control"] == "no-cache"
