import argparse
import getpass
import ipaddress
import sys

from . import audit
from .auth import Auth, PairError
from .config import load_config
from .db import connect, set_setting


def _parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="clicker", description="Manage the Clicker service on this Pi.")
    p.add_argument("--config", default="/etc/clicker/config.toml")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("pair", help="print a one-time code to pair a phone or browser")
    dev = sub.add_parser("devices", help="list or remove paired devices").add_subparsers(dest="sub", required=True)
    dev.add_parser("list")
    dev.add_parser("revoke").add_argument("device_id")
    sub.add_parser("pin", help="reset the PIN").add_subparsers(dest="sub", required=True).add_parser("reset")
    tail = sub.add_parser("audit", help="show recent activity").add_subparsers(dest="sub", required=True).add_parser("tail")
    tail.add_argument("-n", type=int, default=20)
    cfg = sub.add_parser("config", help="change settings").add_subparsers(dest="sub", required=True)
    setp = cfg.add_parser("set")
    setp.add_argument("key", choices=["pc-ip"])
    setp.add_argument("value")
    return p


def main(argv: list[str] | None = None, *, prompt=getpass.getpass, out=sys.stdout) -> int:
    args = _parser().parse_args(argv)
    conn = connect(load_config(args.config).db_path)
    auth = Auth(conn)
    say = lambda s="": print(s, file=out)

    if args.cmd == "pair":
        code = auth.create_pair_code()
        say(f"Pair code: {code[:4]}-{code[4:]}  ({code})")
        say("Enter it in the Clicker app within 10 minutes. It works once.")
        return 0

    if args.cmd == "devices" and args.sub == "list":
        devices = auth.list_devices()
        if not devices:
            say("No paired devices.")
        for d in devices:
            say(f"{d.id}  {d.name:<20}  paired {d.created_at[:16]}  last seen {(d.last_seen_at or '-')[:16]}")
        return 0

    if args.cmd == "devices" and args.sub == "revoke":
        name = next((d.name for d in auth.list_devices() if d.id == args.device_id), None)
        if name is None or not auth.revoke_device(args.device_id):
            say("No device with that id.")
            return 1
        audit.record(conn, action="device_revoked", result="ok", detail=name, user_agent="cli")
        say(f"Removed {name}.")
        return 0

    if args.cmd == "pin":
        first = prompt("New 6-digit PIN: ")
        if prompt("Repeat it: ") != first:
            say("The PINs did not match. Nothing changed.")
            return 1
        try:
            auth.set_pin(first)
        except PairError:
            say("The PIN must be exactly 6 digits. Nothing changed.")
            return 1
        audit.record(conn, action="pin_changed", result="ok", detail="cli", user_agent="cli")
        say("PIN changed. A running service picks it up on the next press.")
        return 0

    if args.cmd == "audit":
        for e in audit.page(conn, before=None, limit=args.n):
            who = e.device_name or "-"
            where = " ".join(x for x in (e.ip, e.country) if x)
            say(f"{e.at[:19]}  {e.action:<16} {e.result:<7} {who:<16} {where}  {e.detail or ''}".rstrip())
        return 0

    if args.cmd == "config":
        try:
            ipaddress.ip_address(args.value)
        except ValueError:
            say("That is not an IP address.")
            return 2
        set_setting(conn, "pc_ip", args.value)
        say(f"PC address set to {args.value}. The status check uses it within 10 seconds.")
        return 0

    return 2


if __name__ == "__main__":
    sys.exit(main())
