# Quorum Vault: Technical Report

CS-3002 Information Security, Topic 9: Secret Sharing and Threshold Cryptography
Team: 24i-2122, 24i-2120, 24i-2089

> Source for the PDF report. Diagrams are Mermaid; render them with any Mermaid-aware editor (VS Code, GitHub, mermaid.live) before exporting to PDF.

## 1. Problem and scenario

A company keeps an emergency vault whose master decryption key must never sit with one person. The key is split among 5 board members so that any 3 of them, entering their shares in the same session, unlock the vault. Any group of 2 or fewer must learn nothing.

## 2. Cryptographic design

### 2.1 Shamir's Secret Sharing

The dealer picks a random polynomial of degree k - 1 whose constant term is the secret, f(x) = s + a1 x + ... + a(k-1) x^(k-1), and gives member i the point (i, f(i)). Any k points determine f by Lagrange interpolation, so s = f(0). With k - 1 points, every value of s is consistent with exactly one polynomial, so the shares carry zero information about s (perfect secrecy).

### 2.2 Library choices

| Need | Choice | Why |
| --- | --- | --- |
| Secret sharing | PyCryptodome `Crypto.Protocol.SecretSharing.Shamir` | Peer-reviewed, maintained, constant-size shares over GF(2^128) |
| Vault encryption | AES-256-GCM (PyCryptodome) | Authenticated: a wrong key fails the tag instead of returning garbage; no padding, so no padding oracle |
| Randomness | `Crypto.Random.get_random_bytes` (OS CSPRNG) | Unpredictable keys and polynomial coefficients |
| Share authentication | HMAC-SHA256 (Python `hmac`) | Detects forged or altered shares before reconstruction |
| Comparisons | `hmac.compare_digest` | Constant time |

PyCryptodome's Shamir works on 16-byte secrets. A 256-bit AES key is therefore split as two independent 16-byte halves that share the same x-coordinates, which is the pattern its documentation recommends. A member's share is the concatenation of both halves, 32 bytes.

### 2.3 Share format

`SSS1-<vault id>-<epoch>-<seat>-<64 hex chars>-<6 hex checksum>`

The checksum (truncated SHA-256 of the body) catches typos and truncation and does **not** count as an attack. The HMAC tag on the server catches deliberate tampering, because an attacker can recompute the checksum but not the HMAC.

## 3. Architecture

```mermaid
flowchart LR
  subgraph Client["Browser (untrusted, holds one share)"]
    UI[React UI<br/>explainer, vaults, ceremony room, lab]
  end
  subgraph Server["FastAPI server (trusted during ceremonies)"]
    API[REST + WebSocket API]
    SVC[Vault and ceremony services]
    CRY[Crypto core<br/>Shamir, AES-GCM, HMAC]
    MEM[(In-memory ceremonies<br/>shares live here only)]
  end
  DB[(SQLite at rest<br/>ciphertext, nonce, tag,<br/>HMAC share tags, audit)]
  UI -- HTTPS JSON --> API
  UI <-- WSS live state --> API
  API --> SVC --> CRY
  SVC --> MEM
  SVC --> DB
```

Separation of concerns: `crypto/` contains only primitives and encoding, `services/` contains protocol logic, `routers/` contains transport, and `services/lab.py` is an isolated adversary simulation module that never touches real vaults.

## 4. Protocol workflows

### 4.1 Dealing a vault

```mermaid
sequenceDiagram
  participant D as Dealer browser
  participant S as Server
  participant DB as SQLite
  D->>S: POST /api/vaults {secret (plaintext), members, k}
  S->>S: key = get_random_bytes(32)
  S->>S: ct = AES-256-GCM(key, secret, AAD = id|epoch|k|n)
  S->>S: shares = Shamir.split(k, n, key halves)
  S->>S: tag_i = HMAC(pepper, id|epoch|i|share_i)
  S->>DB: store ct, nonce, GCM tag, tag_i (no key, no shares)
  S->>S: wipe key buffer
  S-->>D: shares (shown once)
```

### 4.2 Unlock ceremony

```mermaid
sequenceDiagram
  participant M1 as Member 2
  participant M2 as Member 4
  participant M3 as Member 5
  participant S as Server
  participant DB as SQLite
  M1->>S: POST /vaults/{id}/ceremonies
  S-->>M1: ceremony id, dealer token (10 min window)
  par members join over WebSocket
    M1->>S: share_2
    S->>S: verify HMAC tag (compare_digest)
    S-->>M1: participant token, broadcast 1/3
  and
    M2->>S: share_4
    S-->>M2: participant token, broadcast 2/3
  and
    M3->>S: share_5
    S-->>M3: participant token, broadcast 3/3
  end
  S->>DB: load ct
  S->>S: key = Shamir.combine, plaintext = GCM decrypt_and_verify
  S->>S: wipe key and all submitted shares
  M1->>S: GET result (X-Ceremony-Token)
  S-->>M1: plaintext (wiped after every participant reads it)
```

### 4.3 Data flow: plaintext to ciphertext and back

```mermaid
flowchart TB
  P1[Plaintext secret] -->|TLS| K[Server memory]
  K -->|AES-256-GCM| C[Ciphertext + GCM tag]
  C --> DB[(SQLite)]
  K -->|Shamir split| SH[5 shares]
  SH -->|TLS, once| H[Members, offline]
  H -->|3 shares, TLS, ceremony| R[Server memory: verify, combine]
  DB --> R
  R -->|decrypt_and_verify| P2[Plaintext to participants only]
```

## 5. Key lifecycle management

| Stage | Mechanism |
| --- | --- |
| Generation | 32 bytes from the OS CSPRNG via `get_random_bytes` |
| Distribution | Split into n shares; each is shown once to the dealer with per-member copy and download. The server keeps only an HMAC tag per share |
| Storage | Members hold shares offline. Server stores AES-GCM ciphertext bound by AAD to vault id, epoch, k and n, so ciphertext cannot be replayed under different parameters |
| Use | k authenticated shares rebuild the key inside a time-boxed ceremony; it decrypts once and is overwritten |
| Revocation and rotation | A rotation ceremony needs k current shares. The vault gets a fresh key, a new epoch, a new member set and threshold, and fresh shares. Old shares fail with `revoked` because both the epoch and the HMAC tags change |
| Destruction | Key and share buffers are zeroed after use (best effort in CPython) |

## 6. Threat model

**Assets**: vault plaintext, master key, shares.

**Trust boundaries**: browser (holds at most its own share), server (trusted while dealing and during a ceremony), database (honest but curious: may be stolen or inspected).

| Adversary | Capability | Defence | Result |
| --- | --- | --- | --- |
| Thief with up to k - 1 shares | Offline computation | Perfect secrecy of Shamir; 256-bit key | Learns nothing; must brute force 2^256 |
| Malicious member | Submits altered or forged share | HMAC tag per share, constant-time check, lockout | Share rejected and member identified |
| Database thief | Reads all tables | No key or share is stored; GCM ciphertext; HMAC tags under a pepper | Nothing usable |
| Network attacker | Observes or modifies traffic | TLS on the host, HSTS, CSP | No plaintext or shares on the wire |
| Online guesser | Floods share submissions | Per-IP rate limit, 5-failure ceremony lockout, short window | Guessing infeasible |
| Timing attacker | Measures response latency | `compare_digest`; no raw shares stored; GCM has no padding | No timing signal |

**Out of scope (stated assumptions)**: a fully malicious server (it sees the key during dealing and reconstruction), compromised client devices, and denial of service by k or more colluding members. Mitigations for the first are listed in section 10.

## 7. Implementation hurdles

1. **16-byte limit in PyCryptodome Shamir.** Solved by splitting the AES-256 key into two halves with shared x-coordinates and concatenating per-member shares.
2. **SQLite across worker threads.** FastAPI runs sync endpoints in a thread pool; parallel requests on one shared connection raised `InterfaceError`. Fixed with per-thread connections and WAL mode, and covered by a 60-request concurrency test.
3. **Making a timing leak visible.** Python's scheduler noise hides a nanosecond-scale leak, so the lab amplifies per-byte cost to 30 microseconds and takes the median of 7 samples per guess. The constant-time variant uses the same amplified cost, so the comparison is fair.
4. **Typos vs attacks.** A mistyped share must not lock a ceremony. The public checksum separates format errors (not counted) from HMAC failures (counted).
5. **Memory hygiene in Python.** `bytearray` buffers are zeroed after use, but CPython can keep transient copies of immutable `bytes`. Documented as a limitation.

## 8. Security evaluation (measured on the development machine)

| Attack | Vulnerable variant | Patched variant |
| --- | --- | --- |
| Below threshold, GF(257), 2 of 3 shares | n/a (property demo) | 257 of 257 candidate secrets remain consistent; flat distribution |
| Brute force real key with k - 1 shares | n/a | about 27,000 AES-GCM trials/s, so about 10^65 years for 2^256 |
| Malicious share injection | Wrong key reconstructed, GCM rejects, cheater unknown | Forged share rejected by HMAC, backup member used, vault decrypts |
| Timing side channel (3 bytes) | 3 of 3 bytes recovered, lead about 30 us per byte, 5,376 queries | 0 of 3 recovered, timing margin under 0.5 us |
| Time-seeded PRNG dealer | Key regenerated in about 8 ms from zero shares | No seed in the window decrypts |

All attacks are reproducible from the Attack lab page and covered by `backend/tests/test_api.py::test_lab_endpoints`.

## 9. Security vs usability trade-offs

**Threshold choice.** With n = 5, members reachable with probability 0.85 and compromised with probability 0.10 (independent): k = 2 gives 99.78% availability and 8.1% breach risk; k = 3 gives 97.3% availability and 0.86% breach risk; k = 5 gives 44% availability and 0.001% breach risk. k = 3 is the balanced choice for the scenario. The app's Trade-offs page recomputes this interactively.

**Latency** (median, k = 3): split 0.07 ms (n = 5); combine 0.9 ms, growing with k (about 3.7 ms at k = 8, 11.9 ms at k = 16) because each Lagrange term needs field inversions. HMAC verification adds microseconds. AES-GCM round trip costs under 1 ms for 1 MiB.

**Bandwidth**: each share is 32 bytes of value (91 characters encoded), so total share storage grows linearly in n and is independent of the vault size.

**Operational**: the 10 minute window, 5-failure lockout and one-time share display all trade convenience for safety; the app explains each with tooltips.

## 10. Limitations and future work

- Replace the trusted dealer with Feldman or Pedersen verifiable secret sharing so members can check their shares without trusting the server.
- Reconstruct client-side, or use threshold decryption, so the server never sees the key.
- Proactive share refresh: re-randomise shares without changing the key.
- Persistent volume and an HSM-held pepper for production.

## 11. Testing

`python -m pytest -q` runs 16 tests: crypto correctness (every 3-of-5 subset reconstructs, 2 shares do not, fresh randomness per split, encoding round trip, GCM rejects wrong key and AAD, buffer wipe, HMAC tamper detection, GF(257) perfect secrecy), API flows (full unlock over WebSocket, forged share and lockout, typo not counted, rotation revokes old shares, validation and headers, all lab endpoints), and parallel request safety.
