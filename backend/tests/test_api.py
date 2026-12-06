import pytest
from fastapi.testclient import TestClient
from gpiozero.pins.mock import MockFactory

from clicker.access import AccessDenied
from clicker.app import create_app
from clicker.relay import Relay, RelayBusy


class Clock:
    def __init__(self):
        self.t = 1000.0

    def __call__(self):
        return self.t


class FakeTracker:
    confirming_off = False

    def __init__(self, pc="off"):
        self.pc = pc

    def refresh(self):
        pass

    def snapshot(self):
        return {"pc": self.pc, "since": "2026-12-06T00:00:00+00:00"}


class Env:
    def __init__(self, config, verifier=None):
        self.clock = Clock()
        self.pulses = []
        self.relay = Relay(
            17, max_ms=8000, cooldown_s=10, clock=self.clock, sleep=lambda s: None,
            pin_factory=MockFactory(), on_pulse=self.pulses.append,
        )
        self.tracker = FakeTracker()
        self.app = create_app(config, relay=self.relay, tracker=self.tracker, clock=self.clock, access_verifier=verifier)
        self.client = TestClient(self.app)

    def code(self):
        return self.app.state.auth.create_pair_code()

    def pair(self, name="Phone", pin="123456"):
        r = self.client.post("/api/pair", json={"code": self.code(), "deviceName": name, "pin": pin})
        assert r.status_code == 200, r.text
        token = r.json()["deviceToken"]
        return {"Authorization": f"Bearer {token}"}

    def audit(self, h, **q):
        return self.client.get("/api/audit", headers=h, params=q).json()["items"]


@pytest.fixture
def env(config):
    e = Env(config)
    with e.client:
        yield e


def test_routes_require_device_token(env):
    for method, path in [("get", "/api/status"), ("post", "/api/power/press"), ("get", "/api/audit"), ("get", "/api/devices")]:
        r = getattr(env.client, method)(path, headers={"Authorization": "Bearer nope"})
        assert r.status_code == 401 and r.json()["error"] == "device_unauthorized", path


def test_pair_flow_then_status(env):
    h = env.pair()
    r = env.client.get("/api/status", headers=h)
    assert r.json() == {"pc": "off", "since": "2026-12-06T00:00:00+00:00", "busy": False, "cooldownRemaining": None}


def test_first_pair_without_pin_returns_pin_required(env):
    code = env.code()
    r = env.client.post("/api/pair", json={"code": code, "deviceName": "Phone"})
    assert r.status_code == 400 and r.json()["error"] == "pin_required"
    r = env.client.post("/api/pair", json={"code": code, "deviceName": "Phone", "pin": "123456"})
    assert r.status_code == 200


def test_bad_pair_code_audited(env):
    h = env.pair()
    r = env.client.post("/api/pair", json={"code": "ZZZZZZZZ", "deviceName": "x"})
    assert r.status_code == 400 and r.json()["error"] == "pair_code_invalid"
    assert env.audit(h)[0]["action"] == "pair_failed"


def test_press_pulses_500ms_and_audits_ok(env):
    h = env.pair()
    r = env.client.post("/api/power/press", headers=h, json={"pin": "123456"})
    assert r.status_code == 200 and r.json() == {"ok": True}
    assert env.pulses == [500]
    top = env.audit(h)[0]
    assert (top["action"], top["result"], top["deviceName"]) == ("power_press", "ok", "Phone")


def test_press_refused_when_on_without_force(env):
    h = env.pair()
    env.tracker.pc = "on"
    r = env.client.post("/api/power/press", headers=h, json={"pin": "123456"})
    assert r.status_code == 409 and r.json()["error"] == "pc_already_on"
    assert env.pulses == []
    top = env.audit(h)[0]
    assert (top["action"], top["result"], top["detail"]) == ("power_press", "denied", "pc_already_on")


def test_press_allowed_when_unknown(env):
    h = env.pair()
    env.tracker.pc = "unknown"
    assert env.client.post("/api/power/press", headers=h, json={"pin": "123456"}).status_code == 200
    assert env.pulses == [500]


def test_press_force_when_on(env):
    h = env.pair()
    env.tracker.pc = "on"
    assert env.client.post("/api/power/press", headers=h, json={"pin": "123456", "force": True}).status_code == 200
    assert env.pulses == [500]


def test_shut_down_refused_when_already_off(env):
    h = env.pair()
    env.tracker.pc = "off"
    r = env.client.post("/api/power/press", headers=h, json={"pin": "123456", "force": True})
    assert r.status_code == 409 and r.json()["error"] == "pc_already_off"
    assert env.pulses == []
    top = env.audit(h)[0]
    assert (top["action"], top["result"], top["detail"]) == ("power_press", "denied", "pc_already_off")


def test_hold_requires_confirm(env):
    h = env.pair()
    r = env.client.post("/api/power/hold", headers=h, json={"pin": "123456"})
    assert r.status_code == 400 and r.json()["error"] == "confirm_required"
    assert env.pulses == []


def test_hold_pulses_6000ms(env):
    h = env.pair()
    env.tracker.pc = "on"
    assert env.client.post("/api/power/hold", headers=h, json={"pin": "123456", "confirm": True}).status_code == 200
    assert env.pulses == [6000]
    assert env.audit(h)[0]["action"] == "power_hold"


def test_wrong_pin_401_and_audit_pin_failed(env):
    h = env.pair()
    r = env.client.post("/api/power/press", headers=h, json={"pin": "000000"})
    assert r.status_code == 401 and r.json()["error"] == "pin_invalid" and r.json()["remaining"] == 4
    assert env.pulses == []
    assert env.audit(h)[0]["action"] == "pin_failed"


def test_locked_423(env):
    h = env.pair()
    for _ in range(4):
        env.client.post("/api/power/press", headers=h, json={"pin": "000000"})
    r = env.client.post("/api/power/press", headers=h, json={"pin": "000000"})
    assert r.status_code == 423 and r.json()["error"] == "pin_locked" and r.json()["retryAfter"] == 900
    actions = [e["action"] for e in env.audit(h)]
    assert actions[:2] == ["pin_locked", "pin_failed"] and actions.count("pin_failed") == 5
    r = env.client.post("/api/power/press", headers=h, json={"pin": "123456"})
    assert r.status_code == 423
    assert env.pulses == []


def test_busy_409_and_cooldown_429_with_retry_after(env):
    h = env.pair()
    assert env.client.post("/api/power/press", headers=h, json={"pin": "123456"}).status_code == 200
    env.clock.t += 4
    r = env.client.post("/api/power/press", headers=h, json={"pin": "123456"})
    assert r.status_code == 429 and r.json()["error"] == "cooldown" and r.json()["retryAfter"] == 6
    status = env.client.get("/api/status", headers=h).json()
    assert status["cooldownRemaining"] == pytest.approx(6)

    def busy(ms):
        raise RelayBusy()

    env.clock.t += 20
    env.relay.pulse = busy
    r = env.client.post("/api/power/press", headers=h, json={"pin": "123456"})
    assert r.status_code == 409 and r.json()["error"] == "busy"


def test_double_tap_one_pulse(env):
    h = env.pair()
    codes = [env.client.post("/api/power/press", headers=h, json={"pin": "123456"}).status_code for _ in range(2)]
    assert codes == [200, 429]
    assert env.pulses == [500]


def test_audit_paging_and_kind(env):
    h = env.pair()
    env.client.post("/api/power/press", headers=h, json={"pin": "000000"})
    env.client.post("/api/power/press", headers=h, json={"pin": "123456"})
    first = env.client.get("/api/audit", headers=h, params={"limit": 2}).json()
    assert [e["action"] for e in first["items"]] == ["power_press", "pin_failed"]
    rest = env.client.get("/api/audit", headers=h, params={"limit": 2, "before": first["nextBefore"]}).json()
    assert [e["action"] for e in rest["items"]] == ["pair", "service_started"] and rest["nextBefore"] is None
    assert [e["action"] for e in env.audit(h, kind="power")] == ["power_press"]
    assert env.client.get("/api/audit", headers=h, params={"limit": 500}).status_code == 422


def test_revoke_needs_the_right_pin(env):
    h = env.pair()
    me = env.client.get("/api/devices", headers=h).json()["items"][0]["id"]
    assert env.client.post(f"/api/devices/{me}/revoke", headers=h, json={}).status_code == 422
    r = env.client.post(f"/api/devices/{me}/revoke", headers=h, json={"pin": "000000"})
    assert r.status_code == 401 and r.json()["error"] == "pin_invalid"
    assert env.client.get("/api/status", headers=h).status_code == 200
    top = env.audit(h)[0]
    assert (top["action"], top["detail"]) == ("pin_failed", "device_revoke")


def test_revoke_device_then_its_token_401(env):
    h1 = env.pair("Phone")
    h2 = env.pair("Laptop")
    devices = env.client.get("/api/devices", headers=h1).json()["items"]
    assert [(d["name"], d["current"]) for d in devices] == [("Phone", True), ("Laptop", False)]
    laptop = devices[1]["id"]
    assert env.client.post(f"/api/devices/{laptop}/revoke", headers=h1, json={"pin": "123456"}).status_code == 200
    assert env.client.get("/api/status", headers=h2).status_code == 401
    assert env.client.post(f"/api/devices/{laptop}/revoke", headers=h1, json={"pin": "123456"}).status_code == 404
    top = env.audit(h1)[0]
    assert (top["action"], top["detail"]) == ("device_revoked", "Laptop")


def test_change_pin(env):
    h = env.pair()
    r = env.client.post("/api/pin", headers=h, json={"currentPin": "123456", "newPin": "654321"})
    assert r.status_code == 200
    assert env.client.post("/api/power/press", headers=h, json={"pin": "654321"}).status_code == 200
    assert env.client.post("/api/pin", headers=h, json={"currentPin": "123456", "newPin": "12"}).status_code in (401, 422)


def test_unknown_fields_rejected(env):
    h = env.pair()
    r = env.client.post("/api/power/press", headers=h, json={"pin": "123456", "ms": 99999})
    assert r.status_code == 422 and r.json()["error"] == "invalid_request"
    assert env.pulses == []


def test_ip_country_from_cf_headers_in_audit(env):
    h = env.pair()
    env.client.post("/api/power/press", headers={**h, "CF-Connecting-IP": "112.198.1.2", "CF-IPCountry": "PH"}, json={"pin": "123456"})
    top = env.audit(h)[0]
    assert (top["ip"], top["country"]) == ("112.198.1.2", "PH")


class DenyAll:
    def verify(self, assertion):
        if assertion != "good":
            raise AccessDenied("nope")
        return "me@example.com"


def test_access_enabled_missing_header_403_and_audited(config):
    e = Env(config, verifier=DenyAll())
    with e.client:
        assert e.client.get("/api/health").status_code == 200
        r = e.client.get("/api/status")
        assert r.status_code == 403 and r.json()["error"] == "access_denied"
        ok = {"Cf-Access-Jwt-Assertion": "good"}
        r = e.client.post("/api/pair", headers=ok, json={"code": e.code(), "deviceName": "P", "pin": "123456"})
        h = {**ok, "Authorization": f"Bearer {r.json()['deviceToken']}"}
        assert e.audit(h)[1]["action"] == "access_rejected"


class LoopSpy:
    def __init__(self):
        self.on_loop = []

    def verify(self, assertion):
        import asyncio
        try:
            asyncio.get_running_loop()
            self.on_loop.append(True)
        except RuntimeError:
            self.on_loop.append(False)
        return "me@example.com"


def test_access_check_runs_off_the_event_loop(config):
    spy = LoopSpy()
    e = Env(config, verifier=spy)
    with e.client:
        e.client.get("/api/status")
    assert spy.on_loop == [False]
