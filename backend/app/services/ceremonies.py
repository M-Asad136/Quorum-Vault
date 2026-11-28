"""Unlock and rotation ceremonies.

A ceremony is a short-lived, in-memory session where members submit their
shares within a time window. Shares are authenticated on arrival, kept only in
process memory, and discarded the moment the threshold is reached or the
ceremony ends. Nothing about a submitted share is written to disk.
"""

import asyncio
import secrets
import time
from dataclasses import dataclass, field

from fastapi import WebSocket
from starlette.concurrency import run_in_threadpool

from .. import config
from ..crypto.integrity import token_hash
from ..crypto.shamir_core import Share
from . import vaults
from .vaults import VaultError


@dataclass
class Submission:
    index: int
    name: str
    share: Share | None
    token_hash: str
    at: float


@dataclass
class Ceremony:
    id: str
    vault_id: str
    vault_name: str
    purpose: str
    k: int
    n: int
    epoch: int
    members: list[dict]
    created_at: float
    expires_at: float
    dealer_token_hash: str
    rekey: dict | None = None
    status: str = "open"
    submissions: dict[int, Submission] = field(default_factory=dict)
    failed_attempts: int = 0
    events: list[dict] = field(default_factory=list)
    result: dict | None = None
    result_meta: dict | None = None
    result_expires_at: float = 0
    released_to: set[str] = field(default_factory=set)
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)

    def event(self, kind: str, message: str, seat: int | None = None) -> None:
        self.events.append({"ts": time.time(), "kind": kind, "seat": seat, "message": message})
        self.events = self.events[-40:]

    def public(self) -> dict:
        return {
            "id": self.id,
            "vault_id": self.vault_id,
            "vault_name": self.vault_name,
            "purpose": self.purpose,
            "k": self.k,
            "n": self.n,
            "epoch": self.epoch,
            "status": self.status,
            "created_at": self.created_at,
            "expires_at": self.expires_at,
            "server_time": time.time(),
            "accepted": len(self.submissions),
            "failed_attempts": self.failed_attempts,
            "max_failed_attempts": config.MAX_FAILED_ATTEMPTS,
            "members": [
                {
                    "index": m["index"],
                    "name": m["name"],
                    "submitted": m["index"] in self.submissions,
                    "submitted_at": self.submissions[m["index"]].at if m["index"] in self.submissions else None,
                }
                for m in self.members
            ],
            "rekey": self.rekey,
            "result_meta": self.result_meta,
            "events": self.events,
        }


class Hub:
    def __init__(self) -> None:
        self.sockets: dict[str, set[WebSocket]] = {}

    async def join(self, cid: str, ws: WebSocket) -> None:
        self.sockets.setdefault(cid, set()).add(ws)

    def leave(self, cid: str, ws: WebSocket) -> None:
        self.sockets.get(cid, set()).discard(ws)

    async def broadcast(self, cid: str, payload: dict) -> None:
        dead = []
        for ws in list(self.sockets.get(cid, set())):
            try:
                await ws.send_json(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.leave(cid, ws)


hub = Hub()
_ceremonies: dict[str, Ceremony] = {}


def _wipe_shares(c: Ceremony) -> None:
    for s in c.submissions.values():
        s.share = None


def _expire(c: Ceremony, now: float) -> bool:
    changed = False
    if c.status == "open" and now > c.expires_at:
        c.status = "expired"
        _wipe_shares(c)
        c.event("expired", "Ceremony window closed before the threshold was reached. Submitted shares were discarded.")
        vaults.log(c.vault_id, "ceremony_expired", c.id)
        changed = True
    if c.result is not None and now > c.result_expires_at:
        c.result = None
        c.event("result_wiped", "Decrypted result was wiped from server memory.")
        changed = True
    return changed


async def sweep() -> None:
    now = time.time()
    for c in list(_ceremonies.values()):
        if _expire(c, now):
            await hub.broadcast(c.id, {"type": "state", "ceremony": c.public()})
        if now - c.created_at > 3600:
            _ceremonies.pop(c.id, None)


def get(cid: str) -> Ceremony:
    c = _ceremonies.get(cid)
    if not c:
        raise VaultError("not_found", "Ceremony not found or already closed.", 404)
    _expire(c, time.time())
    return c


def create(vault_id: str, purpose: str, rekey: dict | None) -> tuple[Ceremony, str]:
    vault = vaults.get_vault(vault_id)
    if purpose not in ("unlock", "rotate"):
        raise VaultError("purpose", "Unknown ceremony purpose.")
    if purpose == "rotate":
        if not rekey:
            raise VaultError("rekey", "Rotation needs the new member list and threshold.")
        vaults._clean_members(rekey["members"])
        if not (2 <= rekey["k"] <= len(rekey["members"])):
            raise VaultError("threshold", "New threshold must be between 2 and the number of new members.")
    if len(_ceremonies) > 500:
        raise VaultError("busy", "Too many active ceremonies. Try again shortly.", 503)
    dealer_token = secrets.token_urlsafe(32)
    now = time.time()
    c = Ceremony(
        id=secrets.token_urlsafe(9),
        vault_id=vault_id,
        vault_name=vault["name"],
        purpose=purpose,
        k=vault["k"],
        n=vault["n"],
        epoch=vault["epoch"],
        members=vault["members"],
        created_at=now,
        expires_at=now + config.CEREMONY_TTL_SECONDS,
        dealer_token_hash=token_hash(dealer_token),
        rekey=rekey if purpose == "rotate" else None,
    )
    c.event("opened", f"{'Unlock' if purpose == 'unlock' else 'Rotation'} ceremony opened. {c.k} of {c.n} shares required.")
    _ceremonies[c.id] = c
    vaults.log(vault_id, "ceremony_opened", f"{purpose} ceremony {c.id}")
    return c, dealer_token


async def submit(cid: str, member_index: int, share_text: str) -> tuple[Ceremony, str]:
    c = get(cid)
    async with c.lock:
        if c.status != "open":
            raise VaultError("closed", f"This ceremony is {c.status}.", 409)
        member = next((m for m in c.members if m["index"] == member_index), None)
        if not member:
            raise VaultError("wrong_seat", "No member holds that seat.")
        if member_index in c.submissions:
            raise VaultError("duplicate", f"{member['name']} has already submitted a share.", 409)
        try:
            share = await run_in_threadpool(vaults.verify_share, c.vault_id, member_index, share_text)
        except VaultError as e:
            if e.code not in ("format", "checksum"):
                c.failed_attempts += 1
                vaults.log(c.vault_id, "share_rejected", f"seat {member_index}: {e.code}")
                c.event("rejected", f"Seat {member_index} ({member['name']}): {e.message}", member_index)
                if c.failed_attempts >= config.MAX_FAILED_ATTEMPTS:
                    c.status = "locked"
                    _wipe_shares(c)
                    c.event("locked", "Too many invalid shares. Ceremony locked and all submitted shares discarded.")
                    vaults.log(c.vault_id, "ceremony_locked", c.id)
                await hub.broadcast(c.id, {"type": "state", "ceremony": c.public()})
            raise
        token = secrets.token_urlsafe(32)
        c.submissions[member_index] = Submission(member_index, member["name"], share, token_hash(token), time.time())
        c.event("accepted", f"Seat {member_index} ({member['name']}) share authenticated. {len(c.submissions)} of {c.k}.", member_index)
        vaults.log(c.vault_id, "share_accepted", f"seat {member_index}")
        await hub.broadcast(c.id, {"type": "state", "ceremony": c.public()})

        if len(c.submissions) >= c.k:
            await _complete(c)
        return c, token


async def _complete(c: Ceremony) -> None:
    shares = [s.share for s in c.submissions.values() if s.share is not None]
    c.status = "combining"
    await hub.broadcast(c.id, {"type": "state", "ceremony": c.public()})
    try:
        if c.purpose == "unlock":
            plaintext, meta = await run_in_threadpool(vaults.unlock, c.vault_id, shares)
            c.result = {"plaintext": plaintext.decode(errors="replace")}
            c.result_meta = meta
            c.event("unlocked", f"Threshold reached. Key reconstructed in {meta['reconstruct_ms']} ms and the vault decrypted.")
        else:
            vault, dealt = await run_in_threadpool(vaults.rotate, c.vault_id, shares, c.rekey["members"], c.rekey["k"])
            c.result = {"vault": vault, "shares": [d.__dict__ for d in dealt]}
            c.result_meta = {"new_epoch": vault["epoch"], "key_fingerprint": vault["key_fingerprint"], "seats_used": sorted(s.index for s in shares)}
            c.event("rotated", f"Vault re-keyed to epoch {vault['epoch']}. Every old share is now revoked.")
        c.status = "complete"
        c.result_expires_at = time.time() + config.RESULT_TTL_SECONDS
    except VaultError as e:
        c.status = "failed"
        c.event("failed", e.message)
    finally:
        _wipe_shares(c)
    await hub.broadcast(c.id, {"type": "state", "ceremony": c.public()})


def result(cid: str, token: str) -> dict:
    c = get(cid)
    if c.status != "complete":
        raise VaultError("not_ready", "The ceremony has not completed.", 409)
    th = token_hash(token or "")
    if c.purpose == "unlock":
        allowed = any(secrets.compare_digest(th, s.token_hash) for s in c.submissions.values())
    else:
        allowed = secrets.compare_digest(th, c.dealer_token_hash)
    if not allowed:
        raise VaultError("forbidden", "Only participants of this ceremony can read the result." if c.purpose == "unlock"
                         else "Only the member who opened the rotation can collect the new shares.", 403)
    if c.result is None:
        raise VaultError("wiped", "The result has already been wiped from server memory.", 410)
    payload = {**c.result, "meta": c.result_meta}
    if c.purpose == "unlock":
        c.released_to.add(th)
        if len(c.released_to) >= len(c.submissions):
            c.result = None
            c.event("result_wiped", "Every participant has read the result. Plaintext wiped from server memory.")
    else:
        c.result = None
        c.event("result_wiped", "New shares were delivered once and wiped from server memory.")
    return payload


async def cancel(cid: str, token: str) -> Ceremony:
    c = get(cid)
    if not secrets.compare_digest(token_hash(token or ""), c.dealer_token_hash):
        raise VaultError("forbidden", "Only the member who opened the ceremony can cancel it.", 403)
    if c.status == "open":
        c.status = "cancelled"
        _wipe_shares(c)
        c.event("cancelled", "Ceremony cancelled. Submitted shares discarded.")
        vaults.log(c.vault_id, "ceremony_cancelled", c.id)
        await hub.broadcast(c.id, {"type": "state", "ceremony": c.public()})
    return c
