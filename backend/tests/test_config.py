from clicker.config import load_config


def test_load_config_defaults(tmp_path):
    p = tmp_path / "config.toml"
    p.write_text(f'db_path = "{(tmp_path / "c.db").as_posix()}"\n')
    c = load_config(str(p))
    assert c.gpio_pin == 17
    assert c.press_ms == 500
    assert c.hold_ms == 6000
    assert c.max_ms == 8000
    assert c.cooldown_s == 10
    assert c.access_enabled is False
    assert c.pc_ip is None
