"""AES-256-GCM envelope for the vault contents (PyCryptodome)."""

import hashlib
from dataclasses import dataclass

from Crypto.Cipher import AES
from Crypto.Random import get_random_bytes

NONCE_LEN = 12


@dataclass(frozen=True)
class Sealed:
    nonce: bytes
    ciphertext: bytes
    tag: bytes


def new_master_key() -> bytearray:
    return bytearray(get_random_bytes(32))


def vault_aad(vault_id: str, epoch: int, k: int, n: int) -> bytes:
    return f"quorum-vault|v1|{vault_id}|epoch={epoch}|k={k}|n={n}".encode()


def seal(key: bytes, plaintext: bytes, aad: bytes) -> Sealed:
    nonce = get_random_bytes(NONCE_LEN)
    cipher = AES.new(bytes(key), AES.MODE_GCM, nonce=nonce)
    cipher.update(aad)
    ct, tag = cipher.encrypt_and_digest(plaintext)
    return Sealed(nonce, ct, tag)


def open_sealed(key: bytes, sealed: Sealed, aad: bytes) -> bytes:
    cipher = AES.new(bytes(key), AES.MODE_GCM, nonce=sealed.nonce)
    cipher.update(aad)
    return cipher.decrypt_and_verify(sealed.ciphertext, sealed.tag)


def fingerprint(key: bytes) -> str:
    return hashlib.sha256(b"fp|" + bytes(key)).hexdigest()[:16]


def wipe(buf: bytearray) -> None:
    """Best effort zeroisation. CPython may keep other copies; see report."""
    for i in range(len(buf)):
        buf[i] = 0
