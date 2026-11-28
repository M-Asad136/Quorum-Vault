"""Attack simulations. Each one runs against a throwaway secret, never a real
vault, and has a vulnerable and a patched variant."""

import hmac
import random
import secrets
import statistics
import time

from Crypto.Random import get_random_bytes

from ..crypto import integrity, shamir_core, toy_field, vault_crypto
from ..crypto.shamir_core import Share

LAB_PEPPER = secrets.token_bytes(32)


# 1. Threshold privacy -------------------------------------------------------

def _aes_trial_rate() -> float:
    key = get_random_bytes(32)
    sealed = vault_crypto.seal(key, b"x" * 64, b"lab")
    trials = 400
    t0 = time.perf_counter()
    for _ in range(trials):
        try:
            vault_crypto.open_sealed(get_random_bytes(32), sealed, b"lab")
        except ValueError:
            pass
    return trials / (time.perf_counter() - t0)


def threshold_privacy(secret: int, k: int, n: int, revealed: int) -> dict:
    if not (2 <= k <= n <= 8) or not (1 <= revealed <= n) or not (0 <= secret < toy_field.P):
        raise ValueError("invalid parameters")
    coeffs, shares = toy_field.split(secret, k, n)
    known = shares[:revealed]
    out = {"field": toy_field.P, "k": k, "n": n, "revealed": revealed, "shares": known, "polynomial": coeffs}
    if revealed >= k:
        rec = toy_field.interpolate(known[:k])
        out.update({"recovered": True, "recovered_secret": rec[0], "candidates": 1})
    else:
        if revealed < k - 1:
            # pad with attacker-chosen extra points: still every secret fits
            extra = [(x, secrets.randbelow(toy_field.P)) for x in range(revealed + 1, k)]
            fit_points = known + extra
        else:
            fit_points = known
        cands = toy_field.candidates_for(fit_points, k)
        sample = [cands[i] for i in sorted({secret, 0, 64, 128, 200, 256})]
        out.update({
            "recovered": False,
            "candidates": len(cands),
            "histogram": [1] * len(cands),
            "sample_polynomials": sample,
        })
    rate = _aes_trial_rate()
    seconds = 2 ** 256 / rate
    out["real_system"] = {
        "field": "GF(2^128) x 2 halves",
        "keyspace_bits": 256,
        "measured_trials_per_second": round(rate),
        "brute_force_years": f"{seconds / 31_557_600:.3e}",
        "note": "With k-1 real shares the attacker learns nothing, so the only attack is guessing the 256-bit key.",
    }
    return out


# 2. Malicious share ----------------------------------------------------------

def malicious_share(verified: bool, cheater_seat: int) -> dict:
    k, n = 3, 5
    if not (1 <= cheater_seat <= k):
        raise ValueError("cheater must be one of the first three seats")
    key = bytes(vault_crypto.new_master_key())
    plaintext = b"Board directive 7: approve emergency release of escrow funds."
    aad = b"lab-vault"
    sealed = vault_crypto.seal(key, plaintext, aad)
    shares = shamir_core.split_secret(key, k, n)
    tags = {s.index: integrity.share_tag(LAB_PEPPER, "lab", 1, s.index, s.value) for s in shares}

    delta = get_random_bytes(32)
    submitted = []
    for s in shares[:k]:
        if s.index == cheater_seat:
            submitted.append(Share(s.index, bytes(a ^ b for a, b in zip(s.value, delta))))
        else:
            submitted.append(s)

    steps = [{"kind": "info", "text": f"Dealer split a fresh AES-256 key into {n} shares, threshold {k}."},
             {"kind": "attack", "text": f"Seat {cheater_seat} submits a modified share (XOR with a random 32-byte delta)."}]
    result = {"verified": verified, "cheater_seat": cheater_seat, "true_key_fp": vault_crypto.fingerprint(key)}

    if not verified:
        rec = shamir_core.combine_shares(submitted)
        result["reconstructed_key_fp"] = vault_crypto.fingerprint(rec)
        steps.append({"kind": "info", "text": "Server combines the three shares with no authentication."})
        try:
            vault_crypto.open_sealed(rec, sealed, aad)
            steps.append({"kind": "ok", "text": "Decryption succeeded."})
            result["outcome"] = "decrypted"
        except ValueError as e:
            steps.append({"kind": "fail", "text": f"AES-GCM rejected the key: {e}. The vault stays locked."})
            steps.append({"kind": "fail", "text": "Honest members cannot tell which share was bad, so one cheater can block every unlock (denial of service) and, without GCM, could steer the output."})
            result["outcome"] = "decrypt_failed"
            result["cheater_identified"] = False
    else:
        good = []
        for s in submitted:
            ok = integrity.verify_share_tag(LAB_PEPPER, "lab", 1, s.index, s.value, tags[s.index])
            steps.append({"kind": "ok" if ok else "fail", "text": f"Seat {s.index}: HMAC tag {'valid' if ok else 'INVALID, share rejected before use'}."})
            if ok:
                good.append(s)
        backup = shares[k]
        steps.append({"kind": "info", "text": f"Ceremony asks for another member. Seat {backup.index} submits an authentic share."})
        good.append(backup)
        rec = shamir_core.combine_shares(good)
        result["reconstructed_key_fp"] = vault_crypto.fingerprint(rec)
        pt = vault_crypto.open_sealed(rec, sealed, aad)
        steps.append({"kind": "ok", "text": f"Key reconstructed and vault decrypted: \"{pt.decode()}\""})
        result["outcome"] = "decrypted"
        result["cheater_identified"] = True
    result["steps"] = steps
    return result


# 3. Timing side channel -------------------------------------------------------

PER_BYTE_COST_S = 30e-6


def _spin(seconds: float) -> None:
    end = time.perf_counter() + seconds
    while time.perf_counter() < end:
        pass


def naive_equals(a: bytes, b: bytes) -> bool:
    """Early-exit comparison. Each matching byte costs extra work, which is
    amplified here (30 us/byte) so the leak is visible over HTTP-free noise."""
    if len(a) != len(b):
        return False
    for x, y in zip(a, b):
        if x != y:
            return False
        _spin(PER_BYTE_COST_S)
    return True


def constant_time_equals(a: bytes, b: bytes) -> bool:
    ok = hmac.compare_digest(a, b)
    _spin(PER_BYTE_COST_S * len(a))
    return ok


def timing_attack(constant_time: bool, positions: int = 3, samples: int = 7) -> dict:
    positions = max(1, min(positions, 4))
    stored = get_random_bytes(16)
    check = constant_time_equals if constant_time else naive_equals
    known = b""
    first_profile = []
    per_position = []
    queries = 0
    t_start = time.perf_counter()
    for pos in range(positions):
        timings = []
        for c in range(256):
            guess = known + bytes([c]) + b"\x00" * (len(stored) - pos - 1)
            ts = []
            for _ in range(samples):
                t0 = time.perf_counter_ns()
                check(guess, stored)
                ts.append(time.perf_counter_ns() - t0)
                queries += 1
            timings.append(statistics.median(ts))
        best = max(range(256), key=lambda i: timings[i])
        ranked = sorted(timings)
        per_position.append({
            "position": pos,
            "guessed": best,
            "actual": stored[pos],
            "correct": best == stored[pos],
            "margin_us": round((ranked[-1] - ranked[-2]) / 1000, 2),
        })
        if pos == 0:
            first_profile = [round(t / 1000, 2) for t in timings]
        known += bytes([best])
    recovered = sum(p["correct"] for p in per_position)
    return {
        "constant_time": constant_time,
        "positions": positions,
        "queries": queries,
        "elapsed_s": round(time.perf_counter() - t_start, 2),
        "per_position": per_position,
        "profile_byte0_us": first_profile,
        "actual_byte0": stored[0],
        "recovered_bytes": recovered,
        "full_attack_queries": 32 * 256 * samples,
        "lesson": "An early-exit comparison runs longer the more leading bytes match, so the attacker learns the stored value one byte at a time. "
                  "hmac.compare_digest always inspects every byte, and the vault never stores raw shares at all.",
    }


# 4. Weak randomness -------------------------------------------------------

def weak_rng(secure: bool, window: int = 300) -> dict:
    window = max(30, min(window, 3600))
    now = int(time.time())
    created = now - secrets.randbelow(window)
    plaintext = b"MASTER RECOVERY CODES: 4471-9902-1137"
    aad = b"lab-weak-rng"
    if secure:
        key = get_random_bytes(32)
        dealer = "Crypto.Random.get_random_bytes (OS CSPRNG)"
    else:
        key = random.Random(created).randbytes(32)
        dealer = "random.Random(seed=int(time.time())), a Mersenne Twister"
    sealed = vault_crypto.seal(key, plaintext, aad)
    shares = shamir_core.split_secret(key, 3, 5)

    t0 = time.perf_counter()
    found = None
    tried = 0
    for seed in range(now, now - window - 1, -1):
        tried += 1
        guess = random.Random(seed).randbytes(32)
        try:
            pt = vault_crypto.open_sealed(guess, sealed, aad)
            found = {"seed": seed, "plaintext": pt.decode()}
            break
        except ValueError:
            continue
    elapsed = time.perf_counter() - t0
    return {
        "secure": secure,
        "dealer_rng": dealer,
        "window_seconds": window,
        "seeds_tried": tried,
        "elapsed_ms": round(elapsed * 1000, 1),
        "shares_used_by_attacker": 0,
        "found": found,
        "actual_created": created if not secure else None,
        "share_preview": shamir_core.encode_share("0000000000", 1, shares[0])[:40] + "...",
        "lesson": "Shamir is only as strong as its randomness. With a time-seeded PRNG the attacker regenerates the key without holding a single share."
                  if not secure else "With an OS CSPRNG there is no seed to search. Every key in the window failed AES-GCM authentication.",
    }


# Benchmarks ---------------------------------------------------------------

def benchmark(repeats: int = 5) -> dict:
    repeats = max(1, min(repeats, 20))
    key = get_random_bytes(32)
    grid = []
    for n in (3, 5, 8, 12, 16):
        for k in sorted({2, 3, (n + 1) // 2, n}):
            if not (2 <= k <= n):
                continue
            split_t, comb_t, ver_t = [], [], []
            for _ in range(repeats):
                t0 = time.perf_counter()
                shares = shamir_core.split_secret(key, k, n)
                split_t.append(time.perf_counter() - t0)
                tags = [integrity.share_tag(LAB_PEPPER, "b", 1, s.index, s.value) for s in shares]
                t0 = time.perf_counter()
                for s, t in zip(shares[:k], tags[:k]):
                    integrity.verify_share_tag(LAB_PEPPER, "b", 1, s.index, s.value, t)
                ver_t.append(time.perf_counter() - t0)
                t0 = time.perf_counter()
                assert shamir_core.combine_shares(shares[:k]) == key
                comb_t.append(time.perf_counter() - t0)
            grid.append({
                "k": k, "n": n,
                "split_ms": round(statistics.median(split_t) * 1000, 3),
                "combine_ms": round(statistics.median(comb_t) * 1000, 3),
                "verify_ms": round(statistics.median(ver_t) * 1000, 4),
                "share_chars": len(shamir_core.encode_share("0123456789", 1, shares[0])),
                "total_share_bytes": 32 * n,
            })
    aes = []
    for size in (256, 4096, 65536, 1048576):
        data = get_random_bytes(size)
        ts = []
        for _ in range(repeats):
            t0 = time.perf_counter()
            sealed = vault_crypto.seal(key, data, b"b")
            vault_crypto.open_sealed(key, sealed, b"b")
            ts.append(time.perf_counter() - t0)
        aes.append({"bytes": size, "roundtrip_ms": round(statistics.median(ts) * 1000, 3)})
    return {"repeats": repeats, "shamir": grid, "aes_gcm": aes}
