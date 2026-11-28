"""Shamir over the small prime field GF(257).

EDUCATIONAL ONLY. Used by the attack lab to make the information-theoretic
argument visible with numbers small enough to enumerate. Real vaults use
PyCryptodome over GF(2^128) (see shamir_core.py).
"""

import secrets

P = 257


def eval_poly(coeffs: list[int], x: int) -> int:
    y = 0
    for c in reversed(coeffs):
        y = (y * x + c) % P
    return y


def split(secret: int, k: int, n: int) -> tuple[list[int], list[tuple[int, int]]]:
    coeffs = [secret % P] + [secrets.randbelow(P) for _ in range(k - 1)]
    return coeffs, [(x, eval_poly(coeffs, x)) for x in range(1, n + 1)]


def interpolate(points: list[tuple[int, int]]) -> list[int]:
    """Return coefficients of the unique polynomial of degree < len(points)."""
    m = len(points)
    result = [0] * m
    for i, (xi, yi) in enumerate(points):
        basis = [1]
        denom = 1
        for j, (xj, _) in enumerate(points):
            if j == i:
                continue
            new = [0] * (len(basis) + 1)
            for d, b in enumerate(basis):
                new[d] = (new[d] - xj * b) % P
                new[d + 1] = (new[d + 1] + b) % P
            basis = new
            denom = denom * (xi - xj) % P
        scale = yi * pow(denom, P - 2, P) % P
        for d in range(m):
            result[d] = (result[d] + scale * basis[d]) % P
    return result


def candidates_for(points: list[tuple[int, int]], k: int) -> list[dict]:
    """For k-1 known points, every candidate secret c gives exactly one
    degree k-1 polynomial through (0, c) and the known points."""
    out = []
    for c in range(P):
        coeffs = interpolate([(0, c)] + points)
        out.append({"secret": c, "coeffs": coeffs})
    return out
