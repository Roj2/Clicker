import pytest
from fastapi.testclient import TestClient

from gpiozero.pins.mock import MockFactory

from clicker.app import create_app
from clicker.config import Config
from clicker.relay import Relay


@pytest.fixture
def config(tmp_path):
    return Config(db_path=str(tmp_path / "clicker.db"))


@pytest.fixture
def client(config):
    relay = Relay(17, max_ms=8000, cooldown_s=10, sleep=lambda s: None, pin_factory=MockFactory())
    tracker = type("T", (), {"confirming_off": False, "refresh": lambda self: None, "snapshot": lambda self: {"pc": "unknown", "since": None}})()
    with TestClient(create_app(config, relay=relay, tracker=tracker)) as c:
        yield c
