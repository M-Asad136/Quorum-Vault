"""Share authentication tags.

The server never stores shares. At dealing time it stores
HMAC-SHA256(pepper, vault|epoch|index|share) for each member, so a submitted
share can be checked before it is used in reconstruction. Comparison is done
with hmac.compare_digest to avoid timing leaks.
"""

import hashlib
import hmac


def share_tag(pepper: bytes, vault_id: str, epoch: int, index: int, value: bytes) -> bytes:
    msg = f"share-tag|v1|{vault_id}|{epoch}|{index}|".encode() + value
    return hmac.new(pepper, msg, hashlib.sha256).digest()


def verify_share_tag(pepper: bytes, vault_id: str, epoch: int, index: int, value: bytes, expected: bytes) -> bool:
    return hmac.compare_digest(share_tag(pepper, vault_id, epoch, index, value), expected)


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()
