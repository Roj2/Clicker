import tomllib
from dataclasses import dataclass, fields


@dataclass
class Config:
    db_path: str
    pc_ip: str | None = None
    gpio_pin: int = 17
    press_ms: int = 500
    hold_ms: int = 6000
    max_ms: int = 8000
    cooldown_s: float = 10
    access_enabled: bool = False
    access_team_domain: str = ""
    access_aud: str = ""
    static_dir: str | None = None
    sim: bool = False


def load_config(path: str) -> Config:
    with open(path, "rb") as f:
        raw = tomllib.load(f)
    known = {f.name for f in fields(Config)}
    unknown = set(raw) - known
    if unknown:
        raise ValueError(f"unknown config keys: {', '.join(sorted(unknown))}")
    return Config(**raw)
