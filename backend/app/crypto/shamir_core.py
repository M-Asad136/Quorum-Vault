"""Shamir k-out-of-n secret sharing for a 256-bit master key.

The arithmetic is done by PyCryptodome (Crypto.Protocol.SecretSharing.Shamir),
which works over GF(2^128) on 16-byte secrets. A 32-byte AES-256 key is split
as two independent 16-byte halves that share the same x-coordinates, the
pattern recommended in the PyCryptodome documentation.
"""

import hashlib
import re
from dataclasses import dataclass

from Crypto.Protocol.SecretSharing import Shamir

KEY_LEN = 32
HALF = 16
SHARE_PREFIX = "SSS1"
_SHARE_RE = re.compile(
    r"^SSS1-(?P<vault>[0-9a-f]{10})-(?P<epoch>\d{1,6})-(?P<index>\d{1,3})-(?P<value>[0-9a-f]{64})-(?P<check>[0-9a-f]{6})$"
)


class ShareFormatError(ValueError):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


@dataclass(frozen=True)
class Share:
    index: int
    value: bytes


@dataclass(frozen=True)
class ParsedShare:
    vault_id: str
    epoch: int
    share: Share


def validate_params(k: int, n: int, max_n: int = 16) -> None:
    if not (2 <= k <= n <= max_n):
        raise ValueError(f"threshold must satisfy 2 <= k <= n <= {max_n}")


def split_secret(secret: bytes, k: int, n: int) -> list[Share]:
    if len(secret) != KEY_LEN:
        raise ValueError("secret must be 32 bytes")
    validate_params(k, n)
    left = Shamir.split(k, n, secret[:HALF])
    right = Shamir.split(k, n, secret[HALF:])
    shares = []
    for (i, lv), (j, rv) in zip(left, right):
        if i != j:
            raise RuntimeError("share index mismatch")
        shares.append(Share(i, lv + rv))
    return shares


def combine_shares(shares: list[Share]) -> bytes:
    if len(shares) < 2:
        raise ValueError("at least two shares are required")
    if len({s.index for s in shares}) != len(shares):
        raise ValueError("duplicate share index")
    left = [(s.index, s.value[:HALF]) for s in shares]
    right = [(s.index, s.value[HALF:]) for s in shares]
    return Shamir.combine(left) + Shamir.combine(right)


def _checksum(body: str) -> str:
    return hashlib.sha256(body.encode()).hexdigest()[:6]


def encode_share(vault_id: str, epoch: int, share: Share) -> str:
    body = f"{vault_id}-{epoch}-{share.index}-{share.value.hex()}"
    return f"{SHARE_PREFIX}-{body}-{_checksum(body)}"


def decode_share(text: str) -> ParsedShare:
    cleaned = "".join(text.split()).lower().replace("sss1-", "SSS1-", 1)
    m = _SHARE_RE.match(cleaned)
    if not m:
        raise ShareFormatError("format", "This does not look like a vault share. Expected SSS1-vault-epoch-index-value-check.")
    body = f"{m['vault']}-{m['epoch']}-{m['index']}-{m['value']}"
    if _checksum(body) != m["check"]:
        raise ShareFormatError("checksum", "Checksum mismatch. The share was probably mistyped or truncated.")
    return ParsedShare(m["vault"], int(m["epoch"]), Share(int(m["index"]), bytes.fromhex(m["value"])))
