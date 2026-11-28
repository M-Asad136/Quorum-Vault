# Quorum Vault

**Shamir's Secret Sharing (k-out-of-n) for a corporate emergency vault.**
CS-3002 Information Security term project, Topic 9: Secret Sharing and Threshold Cryptography.
FAST-NUCES Islamabad. Team: 24i-2122, 24i-2120, 24i-2089.

A master AES-256 key protects a vault. The key is split among 5 board members so that any 3 of them, submitting their shares together in a live ceremony, can unlock it, while any 2 learn nothing about it.

- Live demo: https://quorum-vault.onrender.com (free tier: the first visit after idle can take up to a minute to wake)
- API docs (OpenAPI): https://quorum-vault.onrender.com/api/docs
- Technical report: [docs/Quorum-Vault-Technical-Report.pdf](docs/Quorum-Vault-Technical-Report.pdf)

## Features

| Area | What is implemented |
| --- | --- |
| Cryptographic core | PyCryptodome `Shamir.split/combine` over GF(2^128) on two 16-byte halves of a 256-bit key; AES-256-GCM vault encryption with AAD binding vault id, epoch, k and n; HMAC-SHA256 share tags; `hmac.compare_digest` everywhere |
| Key lifecycle | Generate (OS CSPRNG), distribute (each share shown once), store (server keeps ciphertext and tags only), use (time-boxed ceremony), rotate/revoke (new key, new epoch, old shares fail), destroy (best-effort buffer wipe) |
| Unlock ceremony | Real-time room over WebSocket; members join from any device with the room link; shares authenticated on arrival; 10 min window; lockout after 5 bad shares; result readable only by participants and wiped after reading |
| Rotation | k current members approve a new member set and threshold; vault is re-keyed and every old share is revoked |
| Attack lab | 4 live attacks, each with vulnerable vs patched mode: below-threshold guessing (GF(257) enumeration), malicious share injection, timing side channel (early-exit compare vs `compare_digest`), predictable RNG (time-seeded Mersenne Twister) |
| Trade-offs | Live benchmark of split/combine/verify vs k and n, AES-GCM cost by size, and an interactive binomial model of availability vs collusion risk |
| UX | Animated 6-step explainer of the whole scheme, animated dealing and ceremony dial, guided tour on every page, glossary tooltips, light and dark mode, mobile layout |
| Hardening | CSP, X-Frame-Options, nosniff, Referrer-Policy, HSTS behind HTTPS, per-IP rate limiting, input validation, no-store on API responses |

## Architecture

```
frontend/  React 19 + Vite + Tailwind v4 + Motion (UI, animations, tour)
backend/
  app/crypto/       shamir_core.py   PyCryptodome Shamir, share encoding
                    vault_crypto.py  AES-256-GCM seal/open, key wipe
                    integrity.py     HMAC share tags, constant-time checks
                    toy_field.py     GF(257) Shamir for the attack lab ONLY
  app/services/     vaults.py        create, verify, unlock, rotate
                    ceremonies.py    in-memory ceremonies + WebSocket hub
                    lab.py           attack simulations and benchmarks
  app/routers/api.py REST + WebSocket endpoints
  app/security.py   security headers, rate limiting
  tests/            pytest suite (crypto, API flows, concurrency)
docs/Quorum-Vault-Technical-Report.pdf  technical report (PDF)
docs/technical-report.md  report source with diagrams
```

The backend serves the built frontend, so the whole app is one deployable service.

### REST and WebSocket API

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/api/vaults` | Create vault, returns the n shares once |
| GET | `/api/vaults`, `/api/vaults/{id}`, `/api/vaults/{id}/audit` | Read metadata and audit trail (never keys or shares) |
| POST | `/api/vaults/{id}/ceremonies` | Open an `unlock` or `rotate` ceremony, returns a dealer token |
| GET | `/api/ceremonies/{cid}` | Public ceremony state |
| POST | `/api/ceremonies/{cid}/shares` | Submit a share, returns a participant token |
| GET | `/api/ceremonies/{cid}/result` | Plaintext (participants) or new shares (dealer), header `X-Ceremony-Token` |
| POST | `/api/ceremonies/{cid}/cancel` | Cancel (dealer token) |
| WS | `/ws/ceremonies/{cid}` | Live ceremony state broadcast |
| POST | `/api/lab/threshold`, `/api/lab/malicious`, `/api/lab/timing`, `/api/lab/weak-rng`, `/api/bench` | Attack lab and benchmarks |

## Run locally

Requirements: Python 3.12+ and Node 20+.

```bash
cd backend
python -m venv .venv
.venv/Scripts/activate        # Windows; use source .venv/bin/activate on macOS/Linux
pip install -r requirements-dev.txt
python -m pytest -q
```

```bash
cd frontend
npm install
npm run build                 # backend serves frontend/dist
```

```bash
cd backend
uvicorn app.main:app --port 8000
```

Open http://localhost:8000. For frontend hot reload, run `npm run dev` in `frontend/` (port 5173, proxies `/api` and `/ws` to 8000).

### Demo script (about 3 minutes)

1. **How it works**: let the explainer play, and pause on step 4 to show that two shares fit every secret.
2. **Vaults**: click *Seal and split*, watch the dealing sequence, and download the five share files.
3. **Vault page**: click *Start ceremony*, then *Copy room link* and open it on a second device.
4. Submit Bilal's share into Ayesha's seat to show the *Wrong seat* rejection, then submit seats 2, 4 and 5. The dial fills live on both devices and the vault opens.
5. **Rotate**: remove a member, approve with 3 shares, and show that an old share is now rejected as *Revoked*.
6. **Attack lab**: run each attack in vulnerable mode, then in patched mode.

## Deploy (free tier)

The repo ships a multi-stage `Dockerfile` and a Render blueprint (`render.yaml`).

**Render**: New, then Blueprint, then pick this repo. It builds the Dockerfile, sets a random `SHARE_PEPPER`, and health-checks `/api/health`.

**Railway**: New project, then Deploy from GitHub repo. Railway detects the Dockerfile. Add a `SHARE_PEPPER` variable (any long random string) and expose port 8000.

Environment variables:

| Variable | Default | Meaning |
| --- | --- | --- |
| `SHARE_PEPPER` | random, saved to `DATA_DIR/pepper.key` | HMAC key for share tags. Keep it stable or all existing shares stop verifying |
| `DATA_DIR` | `backend/data` (`/data` in Docker) | SQLite database location |
| `CEREMONY_TTL_SECONDS` | 600 | Ceremony window |
| `MAX_FAILED_ATTEMPTS` | 5 | Bad shares before lockout |
| `RATE_LIMIT_PER_MINUTE` | 120 | POSTs per IP per minute |

Notes: run a **single worker**, because ceremonies live in process memory by design. Free-tier disks are ephemeral, so vaults disappear on redeploy unless you attach a volume at `DATA_DIR`.

## Security summary

See the [technical report (PDF)](docs/Quorum-Vault-Technical-Report.pdf) for the full threat model, data flow diagrams and analysis. In short: the database never contains a key or a share; fewer than k shares are information-theoretically useless; forged shares are rejected before reconstruction; the key exists only in memory for the few milliseconds of a ceremony. Main stated limitation: the server is a trusted dealer during dealing and reconstruction.
