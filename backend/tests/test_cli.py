import io
import re

import pytest

from clicker.app import current_pc_ip
from clicker.auth import Auth
from clicker.cli import main
from clicker.config import Config
from clicker.db import connect


@pytest.fixture
def cfg(tmp_path):
    db = (tmp_path / "c.db").as_posix()
    p = tmp_path / "config.toml"
    p.write_text(f'db_path = "{db}"\npc_ip = "192.168.1.10"\n')
    return str(p), db


def run(cfg, *args, prompts=()):
    out = io.StringIO()
    answers = iter(prompts)
    code = main(["--config", cfg[0], *args], prompt=lambda msg: next(answers), out=out)
    return code, out.getvalue()


def test_pair_prints_8_char_code(cfg):
    code, out = run(cfg, "pair")
    assert code == 0
    assert re.search(r"\b[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}\b", out)
    assert "10 minutes" in out


def test_devices_list_and_revoke(cfg):
    auth = Auth(connect(cfg[1]))
    device_id, _ = auth.redeem_pair_code(auth.create_pair_code(), "Pixel", "123456")
    code, out = run(cfg, "devices", "list")
    assert code == 0 and "Pixel" in out and device_id in out
    assert run(cfg, "devices", "revoke", device_id)[0] == 0
    assert "Pixel" not in run(cfg, "devices", "list")[1]
    assert run(cfg, "devices", "revoke", device_id)[0] == 1


def test_pin_reset_mismatch_exits_1(cfg):
    assert run(cfg, "pin", "reset", prompts=["111111", "222222"])[0] == 1


def test_pin_reset_sets_pin_and_audits(cfg):
    assert run(cfg, "pin", "reset", prompts=["111111", "111111"])[0] == 0
    auth = Auth(connect(cfg[1]))
    auth.check_pin("111111")
    assert "pin_changed" in run(cfg, "audit", "tail")[1]


def test_audit_tail_shows_newest(cfg):
    run(cfg, "pin", "reset", prompts=["111111", "111111"])
    code, out = run(cfg, "audit", "tail", "-n", "5")
    assert code == 0 and "pin_changed" in out.splitlines()[0]


def test_config_set_pc_ip_used_by_app(cfg):
    conn = connect(cfg[1])
    config = Config(db_path=cfg[1], pc_ip="192.168.1.10")
    assert current_pc_ip(conn, config) == "192.168.1.10"
    assert run(cfg, "config", "set", "pc-ip", "192.168.1.50")[0] == 0
    assert current_pc_ip(conn, config) == "192.168.1.50"
    assert run(cfg, "config", "set", "pc-ip", "not-an-ip")[0] == 2
