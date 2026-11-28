import itertools

import pytest
from Crypto.Random import get_random_bytes

from app.crypto import integrity, shamir_core, toy_field, vault_crypto
from app.crypto.shamir_core import Share, ShareFormatError


def test_any_k_subset_reconstructs():
    key = get_random_bytes(32)
    shares = shamir_core.split_secret(key, 3, 5)
    for combo in itertools.combinations(shares, 3):
        assert shamir_core.combine_shares(list(combo)) == key


def test_k_minus_one_shares_do_not_reconstruct():
    key = get_random_bytes(32)
    shares = shamir_core.split_secret(key, 3, 5)
    assert shamir_core.combine_shares(shares[:2]) != key


def test_shares_are_fresh_each_split():
    key = get_random_bytes(32)
    a = shamir_core.split_secret(key, 3, 5)
    b = shamir_core.split_secret(key, 3, 5)
    assert all(x.value != y.value for x, y in zip(a, b))


def test_encode_decode_roundtrip_and_checksum():
    share = Share(4, get_random_bytes(32))
    text = shamir_core.encode_share("abcdef0123", 2, share)
    parsed = shamir_core.decode_share("  " + text.lower() + "\n")
    assert parsed.share == share and parsed.epoch == 2 and parsed.vault_id == "abcdef0123"
    broken = text[:-8] + ("0" if text[-8] != "0" else "1") + text[-7:]
    with pytest.raises(ShareFormatError) as e:
        shamir_core.decode_share(broken)
    assert e.value.code == "checksum"


def test_invalid_params():
    with pytest.raises(ValueError):
        shamir_core.split_secret(get_random_bytes(32), 1, 5)
    with pytest.raises(ValueError):
        shamir_core.split_secret(get_random_bytes(32), 6, 5)


def test_gcm_rejects_wrong_key_and_aad():
    key = vault_crypto.new_master_key()
    sealed = vault_crypto.seal(key, b"hello", b"aad")
    assert vault_crypto.open_sealed(key, sealed, b"aad") == b"hello"
    with pytest.raises(ValueError):
        vault_crypto.open_sealed(get_random_bytes(32), sealed, b"aad")
    with pytest.raises(ValueError):
        vault_crypto.open_sealed(key, sealed, b"other")


def test_wipe_zeroes_buffer():
    key = vault_crypto.new_master_key()
    vault_crypto.wipe(key)
    assert bytes(key) == b"\x00" * 32


def test_share_tag_detects_tampering():
    pepper = get_random_bytes(32)
    v = get_random_bytes(32)
    tag = integrity.share_tag(pepper, "vault", 1, 2, v)
    assert integrity.verify_share_tag(pepper, "vault", 1, 2, v, tag)
    assert not integrity.verify_share_tag(pepper, "vault", 1, 2, bytes([v[0] ^ 1]) + v[1:], tag)
    assert not integrity.verify_share_tag(pepper, "vault", 2, 2, v, tag)


def test_toy_field_every_secret_consistent_with_k_minus_one_shares():
    coeffs, shares = toy_field.split(77, 3, 5)
    cands = toy_field.candidates_for(shares[:2], 3)
    assert len(cands) == toy_field.P
    for c in cands:
        for x, y in shares[:2]:
            assert toy_field.eval_poly(c["coeffs"], x) == y
    assert toy_field.interpolate(shares[:3])[0] == 77
