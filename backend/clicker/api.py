from dataclasses import dataclass
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Header, Query, Request
from pydantic import BaseModel, ConfigDict, Field

from . import audit
from .auth import Auth, Device, PairError, PinInvalid, PinLocked
from .relay import RelayBusy, RelayCooldown


class AppError(Exception):
    def __init__(self, status: int, code: str, message: str, **extra):
        super().__init__(message)
        self.status, self.code, self.message, self.extra = status, code, message, extra


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class PairIn(Strict):
    code: str = Field(max_length=20)
    deviceName: str = Field(max_length=60)
    pin: str | None = Field(default=None, max_length=12)


class PressIn(Strict):
    pin: str = Field(max_length=12)
    force: bool = False


class HoldIn(Strict):
    pin: str = Field(max_length=12)
    confirm: bool = False


class RevokeIn(Strict):
    pin: str = Field(max_length=12)


class PinIn(Strict):
    currentPin: str = Field(max_length=12)
    newPin: str = Field(max_length=12)


@dataclass
class Ctx:
    ip: str | None
    country: str | None
    user_agent: str | None
    device: Device | None = None

    def log(self, request: Request, **kw) -> None:
        dev = {"device_id": self.device.id, "device_name": self.device.name} if self.device else {}
        audit.record(
            request.app.state.conn, ip=self.ip, country=self.country, user_agent=self.user_agent, **{**dev, **kw}
        )


def request_ctx(request: Request) -> Ctx:
    h = request.headers
    ip = h.get("cf-connecting-ip") or (request.client.host if request.client else None)
    return Ctx(ip=ip, country=h.get("cf-ipcountry"), user_agent=(h.get("user-agent") or "")[:200] or None)


def device_ctx(request: Request, ctx: Annotated[Ctx, Depends(request_ctx)],
               authorization: Annotated[str | None, Header()] = None) -> Ctx:
    token = (authorization or "").removeprefix("Bearer ").strip()
    device = request.app.state.auth.device_for_token(token)
    if device is None:
        raise AppError(401, "device_unauthorized", "This device is not paired, or was removed.")
    ctx.device = device
    return ctx


AnyCtx = Annotated[Ctx, Depends(request_ctx)]
DeviceCtx = Annotated[Ctx, Depends(device_ctx)]

router = APIRouter(prefix="/api")


@router.get("/health")
def health():
    return {"ok": True}


@router.post("/pair")
def pair(body: PairIn, request: Request, ctx: AnyCtx):
    auth: Auth = request.app.state.auth
    try:
        device_id, token = auth.redeem_pair_code(body.code, body.deviceName, body.pin)
    except PairError as e:
        if e.code == "pair_code_invalid":
            ctx.log(request, action="pair_failed", result="denied", device_name=body.deviceName[:40])
            raise AppError(400, e.code, "That code is wrong or has expired. Run `clicker pair` on the Pi for a new one.")
        if e.code == "pin_required":
            raise AppError(400, e.code, "Choose a 6-digit PIN to finish setting up.")
        raise AppError(400, e.code, "The PIN must be exactly 6 digits.")
    ctx.log(request, action="pair", result="ok", device_id=device_id, device_name=body.deviceName.strip()[:40])
    return {"deviceToken": token, "deviceId": device_id}


@router.get("/status")
def status(request: Request, ctx: DeviceCtx):
    relay = request.app.state.relay
    remaining = relay.cooldown_remaining()
    return {**request.app.state.tracker.snapshot(), "busy": relay.busy, "cooldownRemaining": round(remaining, 1) or None}


def _verify_pin(request: Request, ctx: Ctx, pin: str, action: str) -> None:
    try:
        request.app.state.auth.check_pin(pin)
    except PinInvalid as e:
        ctx.log(request, action="pin_failed", result="denied", detail=action)
        raise AppError(401, "pin_invalid", "Wrong PIN.", remaining=e.remaining)
    except PinLocked as e:
        if e.just_locked:
            ctx.log(request, action="pin_failed", result="denied", detail=action)
            ctx.log(request, action="pin_locked", result="locked")
        else:
            ctx.log(request, action=action, result="locked", detail="pin_locked")
        raise AppError(423, "pin_locked", "Too many wrong PINs. Try again later.", retryAfter=round(e.retry_after))


def _pulse(request: Request, ctx: Ctx, action: str, ms: int, detail: str | None = None) -> dict:
    try:
        request.app.state.relay.pulse(ms)
    except RelayBusy:
        ctx.log(request, action=action, result="denied", detail="busy")
        raise AppError(409, "busy", "Another press is in progress.")
    except RelayCooldown as e:
        ctx.log(request, action=action, result="denied", detail="cooldown")
        raise AppError(429, "cooldown", "Wait a moment before pressing again.", retryAfter=max(1, round(e.retry_after)))
    except Exception:
        ctx.log(request, action=action, result="error")
        raise
    ctx.log(request, action=action, result="ok", detail=detail)
    return {"ok": True}


@router.post("/power/press")
def power_press(body: PressIn, request: Request, ctx: DeviceCtx):
    _verify_pin(request, ctx, body.pin, "power_press")
    pc = request.app.state.tracker.snapshot()["pc"]
    if pc == "on" and not body.force:
        ctx.log(request, action="power_press", result="denied", detail="pc_already_on")
        raise AppError(409, "pc_already_on", "The PC is already on. Pressing may shut it down.")
    # "force" means shut down. The button is the same, so pressing it now would turn the PC on.
    if pc == "off" and body.force:
        ctx.log(request, action="power_press", result="denied", detail="pc_already_off")
        raise AppError(409, "pc_already_off", "The PC is already off. Pressing would turn it on.")
    return _pulse(request, ctx, "power_press", request.app.state.config.press_ms, "forced" if body.force else None)


@router.post("/power/hold")
def power_hold(body: HoldIn, request: Request, ctx: DeviceCtx):
    _verify_pin(request, ctx, body.pin, "power_hold")
    if not body.confirm:
        raise AppError(400, "confirm_required", "Force off must be confirmed.")
    return _pulse(request, ctx, "power_hold", request.app.state.config.hold_ms)


def _entry(e: audit.AuditEntry) -> dict:
    return {
        "id": e.id, "at": e.at, "deviceId": e.device_id, "deviceName": e.device_name, "action": e.action,
        "result": e.result, "ip": e.ip, "country": e.country, "userAgent": e.user_agent, "detail": e.detail,
    }


@router.get("/audit")
def audit_page(
    request: Request,
    ctx: DeviceCtx,
    before: Annotated[int | None, Query(ge=1)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    kind: Literal["all", "power", "security", "home"] = "all",
):
    rows = audit.page(request.app.state.conn, before=before, limit=limit + 1, kind=kind)
    items = rows[:limit]
    next_before = items[-1].id if len(rows) > limit else None
    return {"items": [_entry(e) for e in items], "nextBefore": next_before}


@router.get("/devices")
def devices(request: Request, ctx: DeviceCtx):
    return {
        "items": [
            {"id": d.id, "name": d.name, "createdAt": d.created_at, "lastSeenAt": d.last_seen_at, "current": d.id == ctx.device.id}
            for d in request.app.state.auth.list_devices()
        ]
    }


@router.post("/devices/{device_id}/revoke")
def revoke(device_id: str, body: RevokeIn, request: Request, ctx: DeviceCtx):
    _verify_pin(request, ctx, body.pin, "device_revoke")
    auth: Auth = request.app.state.auth
    target = next((d for d in auth.list_devices() if d.id == device_id), None)
    if target is None or not auth.revoke_device(device_id):
        raise AppError(404, "not_found", "That device is not paired.")
    ctx.log(request, action="device_revoked", result="ok", detail=target.name)
    return {"ok": True}


@router.post("/pin")
def change_pin(body: PinIn, request: Request, ctx: DeviceCtx):
    _verify_pin(request, ctx, body.currentPin, "pin_change")
    try:
        request.app.state.auth.set_pin(body.newPin)
    except PairError:
        raise AppError(400, "pin_format", "The PIN must be exactly 6 digits.")
    ctx.log(request, action="pin_changed", result="ok")
    return {"ok": True}
