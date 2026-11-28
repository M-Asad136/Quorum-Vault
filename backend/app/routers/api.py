from fastapi import APIRouter, Header, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field

from ..crypto import shamir_core
from ..services import ceremonies, lab, vaults
from ..services.vaults import VaultError

router = APIRouter(prefix="/api")


class CreateVault(BaseModel):
    name: str = Field(max_length=80)
    description: str = Field(default="", max_length=300)
    secret: str = Field(max_length=8192)
    members: list[str] = Field(min_length=2, max_length=10)
    threshold: int = Field(ge=2, le=10)


class Rekey(BaseModel):
    members: list[str] = Field(min_length=2, max_length=10)
    k: int = Field(ge=2, le=10)


class OpenCeremony(BaseModel):
    purpose: str = "unlock"
    rekey: Rekey | None = None


class SubmitShare(BaseModel):
    member_index: int = Field(ge=1, le=16)
    share: str = Field(max_length=300)


class InspectShare(BaseModel):
    share: str = Field(max_length=300)


@router.get("/health")
def health():
    return {"ok": True}


@router.get("/vaults")
def list_vaults():
    return {"vaults": vaults.list_vaults()}


@router.post("/vaults")
def create_vault(body: CreateVault):
    vault, dealt = vaults.create_vault(body.name, body.description, body.secret, body.members, body.threshold)
    return {"vault": vault, "shares": [d.__dict__ for d in dealt]}


@router.get("/vaults/{vault_id}")
def get_vault(vault_id: str):
    return {"vault": vaults.get_vault(vault_id)}


@router.get("/vaults/{vault_id}/audit")
def get_audit(vault_id: str):
    return {"events": vaults.get_audit(vault_id)}


@router.post("/vaults/{vault_id}/ceremonies")
def open_ceremony(vault_id: str, body: OpenCeremony):
    rekey = body.rekey.model_dump() if body.rekey else None
    c, dealer_token = ceremonies.create(vault_id, body.purpose, rekey)
    return {"ceremony": c.public(), "dealer_token": dealer_token}


@router.get("/ceremonies/{cid}")
def get_ceremony(cid: str):
    return {"ceremony": ceremonies.get(cid).public()}


@router.post("/ceremonies/{cid}/shares")
async def submit_share(cid: str, body: SubmitShare):
    c, token = await ceremonies.submit(cid, body.member_index, body.share)
    return {"ceremony": c.public(), "participant_token": token}


@router.get("/ceremonies/{cid}/result")
def ceremony_result(cid: str, x_ceremony_token: str = Header(default="")):
    return ceremonies.result(cid, x_ceremony_token)


@router.post("/ceremonies/{cid}/cancel")
async def cancel_ceremony(cid: str, x_ceremony_token: str = Header(default="")):
    c = await ceremonies.cancel(cid, x_ceremony_token)
    return {"ceremony": c.public()}


@router.post("/shares/inspect")
def inspect_share(body: InspectShare):
    try:
        p = shamir_core.decode_share(body.share)
    except shamir_core.ShareFormatError as e:
        return {"valid_format": False, "code": e.code, "message": e.message}
    return {"valid_format": True, "vault_id": p.vault_id, "epoch": p.epoch, "index": p.share.index}


# Attack lab ----------------------------------------------------------------

class ThresholdBody(BaseModel):
    secret: int = Field(ge=0, le=256)
    k: int = Field(ge=2, le=8)
    n: int = Field(ge=2, le=8)
    revealed: int = Field(ge=1, le=8)


class MaliciousBody(BaseModel):
    verified: bool
    cheater_seat: int = Field(ge=1, le=3)


class TimingBody(BaseModel):
    constant_time: bool
    positions: int = Field(default=3, ge=1, le=4)


class WeakRngBody(BaseModel):
    secure: bool
    window: int = Field(default=300, ge=30, le=3600)


def _lab(fn, *args):
    try:
        return fn(*args)
    except ValueError as e:
        raise VaultError("invalid", str(e))


@router.post("/lab/threshold")
def lab_threshold(body: ThresholdBody):
    return _lab(lab.threshold_privacy, body.secret, body.k, body.n, body.revealed)


@router.post("/lab/malicious")
def lab_malicious(body: MaliciousBody):
    return _lab(lab.malicious_share, body.verified, body.cheater_seat)


@router.post("/lab/timing")
def lab_timing(body: TimingBody):
    return _lab(lab.timing_attack, body.constant_time, body.positions)


@router.post("/lab/weak-rng")
def lab_weak_rng(body: WeakRngBody):
    return _lab(lab.weak_rng, body.secure, body.window)


@router.post("/bench")
def bench():
    return lab.benchmark(5)


ws_router = APIRouter()


@ws_router.websocket("/ws/ceremonies/{cid}")
async def ceremony_ws(ws: WebSocket, cid: str):
    await ws.accept()
    try:
        c = ceremonies.get(cid)
    except VaultError as e:
        await ws.send_json({"type": "error", "code": e.code, "message": e.message})
        await ws.close()
        return
    await ceremonies.hub.join(cid, ws)
    await ws.send_json({"type": "state", "ceremony": c.public()})
    try:
        while True:
            msg = await ws.receive_text()
            if msg == "ping":
                await ws.send_json({"type": "pong"})
    except WebSocketDisconnect:
        pass
    finally:
        ceremonies.hub.leave(cid, ws)
