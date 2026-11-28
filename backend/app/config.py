import hashlib
import os
import secrets
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = Path(os.getenv("DATA_DIR", BASE_DIR / "data"))
DATA_DIR.mkdir(parents=True, exist_ok=True)
DB_PATH = DATA_DIR / "vault.db"
STATIC_DIR = Path(os.getenv("STATIC_DIR", BASE_DIR.parent / "frontend" / "dist"))

CEREMONY_TTL_SECONDS = int(os.getenv("CEREMONY_TTL_SECONDS", "600"))
RESULT_TTL_SECONDS = int(os.getenv("RESULT_TTL_SECONDS", "300"))
MAX_FAILED_ATTEMPTS = int(os.getenv("MAX_FAILED_ATTEMPTS", "5"))
MAX_MEMBERS = 10
MAX_SECRET_BYTES = 8192
RATE_LIMIT_PER_MINUTE = int(os.getenv("RATE_LIMIT_PER_MINUTE", "120"))
ALLOWED_ORIGINS = [o for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o]


def _load_pepper() -> bytes:
    env = os.getenv("SHARE_PEPPER")
    if env:
        try:
            return bytes.fromhex(env)
        except ValueError:
            return hashlib.sha256(env.encode()).digest()
    path = DATA_DIR / "pepper.key"
    if path.exists():
        return bytes.fromhex(path.read_text().strip())
    value = secrets.token_bytes(32)
    path.write_text(value.hex())
    return value


SHARE_PEPPER = _load_pepper()
