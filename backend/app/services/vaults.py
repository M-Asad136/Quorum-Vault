"""Vault lifecycle: create (deal), verify shares, unlock, rotate."""

import secrets
import time
from dataclasses import dataclass

from .. import config, db
from ..crypto import integrity, shamir_core, vault_crypto
from ..crypto.shamir_core import Share, ShareFormatError


class VaultError(Exception):
    def __init__(self, code: str, message: str, status: int = 400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


@dataclass
class DealtShare:
    index: int
    member: str
    share: str


def _new_id() -> str:
    return secrets.token_hex(5)


def _clean_members(members: list[str]) -> list[str]:
    cleaned = [m.strip()[:60] for m in members]
    if any(not m for m in cleaned):
        raise VaultError("members", "Every member needs a name.")
    if len(set(m.lower() for m in cleaned)) != len(cleaned):
        raise VaultError("members", "Member names must be unique.")
    if not (2 <= len(cleaned) <= config.MAX_MEMBERS):
        raise VaultError("members", f"A vault needs between 2 and {config.MAX_MEMBERS} members.")
    return cleaned


def _deal(conn, vault_id: str, epoch: int, key: bytearray, k: int, members: list[str]) -> list[DealtShare]:
    shares = shamir_core.split_secret(bytes(key), k, len(members))
    conn.execute("DELETE FROM members WHERE vault_id = ?", (vault_id,))
    dealt = []
    for share, name in zip(shares, members):
        tag = integrity.share_tag(config.SHARE_PEPPER, vault_id, epoch, share.index, share.value)
        conn.execute(
            "INSERT INTO members (vault_id, idx, name, epoch, share_tag) VALUES (?, ?, ?, ?, ?)",
            (vault_id, share.index, name, epoch, tag),
        )
        dealt.append(DealtShare(share.index, name, shamir_core.encode_share(vault_id, epoch, share)))
    return dealt


def create_vault(name: str, description: str, secret: str, members: list[str], k: int) -> tuple[dict, list[DealtShare]]:
    name = name.strip()[:80]
    if not name:
        raise VaultError("name", "Give the vault a name.")
    data = secret.encode()
    if not data:
        raise VaultError("secret", "The vault needs some contents to protect.")
    if len(data) > config.MAX_SECRET_BYTES:
        raise VaultError("secret", f"Vault contents are limited to {config.MAX_SECRET_BYTES} bytes.")
    members = _clean_members(members)
    n = len(members)
    if not (2 <= k <= n):
        raise VaultError("threshold", "Threshold must be between 2 and the number of members.")

    vault_id = _new_id()
    epoch = 1
    key = vault_crypto.new_master_key()
    try:
        sealed = vault_crypto.seal(key, data, vault_crypto.vault_aad(vault_id, epoch, k, n))
        now = time.time()
        with db.tx() as conn:
            conn.execute(
                "INSERT INTO vaults (id, name, description, k, n, epoch, nonce, ciphertext, tag, key_fingerprint, created_at, updated_at)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (vault_id, name, description.strip()[:300], k, n, epoch, sealed.nonce, sealed.ciphertext,
                 sealed.tag, vault_crypto.fingerprint(key), now, now),
            )
            dealt = _deal(conn, vault_id, epoch, key, k, members)
            db.audit(conn, vault_id, "created", f"{k}-of-{n} vault dealt, epoch {epoch}")
    finally:
        vault_crypto.wipe(key)
    return get_vault(vault_id), dealt


def _row_to_vault(row, members) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "description": row["description"],
        "k": row["k"],
        "n": row["n"],
        "epoch": row["epoch"],
        "key_fingerprint": row["key_fingerprint"],
        "ciphertext_bytes": len(row["ciphertext"]),
        "ciphertext_preview": row["ciphertext"][:24].hex(),
        "nonce": row["nonce"].hex(),
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "unlock_count": row["unlock_count"],
        "members": [{"index": m["idx"], "name": m["name"]} for m in members],
    }


def get_vault(vault_id: str) -> dict:
    conn = db.connect()
    row = conn.execute("SELECT * FROM vaults WHERE id = ?", (vault_id,)).fetchone()
    if not row:
        raise VaultError("not_found", "Vault not found.", 404)
    members = conn.execute("SELECT idx, name FROM members WHERE vault_id = ? ORDER BY idx", (vault_id,)).fetchall()
    return _row_to_vault(row, members)


def list_vaults() -> list[dict]:
    conn = db.connect()
    rows = conn.execute("SELECT * FROM vaults ORDER BY created_at DESC LIMIT 100").fetchall()
    return [get_vault(r["id"]) for r in rows]


def get_audit(vault_id: str) -> list[dict]:
    get_vault(vault_id)
    rows = db.connect().execute(
        "SELECT ts, event, detail FROM audit WHERE vault_id = ? ORDER BY id DESC LIMIT 200", (vault_id,)
    ).fetchall()
    return [dict(r) for r in rows]


def log(vault_id: str, event: str, detail: str = "") -> None:
    with db.tx() as conn:
        db.audit(conn, vault_id, event, detail)


def verify_share(vault_id: str, member_index: int, text: str) -> Share:
    """Authenticate a submitted share. Raises VaultError with a reason code."""
    try:
        parsed = shamir_core.decode_share(text)
    except ShareFormatError as e:
        raise VaultError(e.code, e.message)
    vault = get_vault(vault_id)
    if parsed.vault_id != vault_id:
        raise VaultError("wrong_vault", "This share belongs to a different vault.")
    if parsed.epoch != vault["epoch"]:
        raise VaultError("revoked", f"This share is from epoch {parsed.epoch}. It was revoked when the vault was rotated to epoch {vault['epoch']}.")
    if parsed.share.index != member_index:
        raise VaultError("wrong_seat", f"This share belongs to seat {parsed.share.index}, not seat {member_index}.")
    row = db.connect().execute(
        "SELECT share_tag, epoch FROM members WHERE vault_id = ? AND idx = ?", (vault_id, member_index)
    ).fetchone()
    if not row:
        raise VaultError("wrong_seat", "No member holds that seat.")
    if not integrity.verify_share_tag(config.SHARE_PEPPER, vault_id, parsed.epoch, member_index, parsed.share.value, row["share_tag"]):
        raise VaultError("forged", "Share authentication failed. The value was altered or forged.")
    return parsed.share


def _load_sealed(vault_id: str):
    row = db.connect().execute("SELECT * FROM vaults WHERE id = ?", (vault_id,)).fetchone()
    if not row:
        raise VaultError("not_found", "Vault not found.", 404)
    return row, vault_crypto.Sealed(row["nonce"], row["ciphertext"], row["tag"])


def _reconstruct(row, sealed, shares: list[Share]) -> tuple[bytearray, bytes]:
    key = bytearray(shamir_core.combine_shares(shares[: row["k"]]))
    try:
        plaintext = vault_crypto.open_sealed(key, sealed, vault_crypto.vault_aad(row["id"], row["epoch"], row["k"], row["n"]))
    except ValueError:
        vault_crypto.wipe(key)
        raise VaultError("decrypt_failed", "Reconstructed key failed AES-GCM authentication.", 409)
    return key, plaintext


def unlock(vault_id: str, shares: list[Share]) -> tuple[bytes, dict]:
    row, sealed = _load_sealed(vault_id)
    if len(shares) < row["k"]:
        raise VaultError("threshold", "Not enough shares.")
    t0 = time.perf_counter()
    key, plaintext = _reconstruct(row, sealed, shares)
    elapsed = (time.perf_counter() - t0) * 1000
    fp = vault_crypto.fingerprint(key)
    vault_crypto.wipe(key)
    with db.tx() as conn:
        conn.execute("UPDATE vaults SET unlock_count = unlock_count + 1 WHERE id = ?", (vault_id,))
        db.audit(conn, vault_id, "unlocked", f"seats {sorted(s.index for s in shares[: row['k']])}")
    return plaintext, {"key_fingerprint": fp, "reconstruct_ms": round(elapsed, 2), "seats_used": sorted(s.index for s in shares[: row["k"]])}


def rotate(vault_id: str, shares: list[Share], new_members: list[str], new_k: int) -> tuple[dict, list[DealtShare]]:
    """Re-key: recover plaintext, generate a fresh key, re-encrypt, deal new
    shares. Old shares stop working because the epoch and tags change."""
    row, sealed = _load_sealed(vault_id)
    new_members = _clean_members(new_members)
    n = len(new_members)
    if not (2 <= new_k <= n):
        raise VaultError("threshold", "Threshold must be between 2 and the number of members.")
    old_key, plaintext = _reconstruct(row, sealed, shares)
    vault_crypto.wipe(old_key)
    epoch = row["epoch"] + 1
    key = vault_crypto.new_master_key()
    try:
        new_sealed = vault_crypto.seal(key, plaintext, vault_crypto.vault_aad(vault_id, epoch, new_k, n))
        with db.tx() as conn:
            conn.execute(
                "UPDATE vaults SET k = ?, n = ?, epoch = ?, nonce = ?, ciphertext = ?, tag = ?, key_fingerprint = ?, updated_at = ? WHERE id = ?",
                (new_k, n, epoch, new_sealed.nonce, new_sealed.ciphertext, new_sealed.tag,
                 vault_crypto.fingerprint(key), time.time(), vault_id),
            )
            dealt = _deal(conn, vault_id, epoch, key, new_k, new_members)
            db.audit(conn, vault_id, "rotated", f"new key, {new_k}-of-{n}, epoch {epoch}; all epoch {row['epoch']} shares revoked")
    finally:
        vault_crypto.wipe(key)
    return get_vault(vault_id), dealt
