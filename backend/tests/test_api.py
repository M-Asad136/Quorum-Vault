from fastapi.testclient import TestClient

from app.main import app

MEMBERS = ["Ayesha Siddiqui", "Bilal Qureshi", "Hamza Rauf", "Mehwish Akram", "Usman Tariq"]


def make_vault(client, secret="launch codes: 0417-2290"):
    r = client.post("/api/vaults", json={"name": "Treasury", "secret": secret, "members": MEMBERS, "threshold": 3})
    assert r.status_code == 200, r.text
    return r.json()


def open_ceremony(client, vault_id, **body):
    r = client.post(f"/api/vaults/{vault_id}/ceremonies", json={"purpose": "unlock", **body})
    assert r.status_code == 200, r.text
    return r.json()


def submit(client, cid, seat, share):
    return client.post(f"/api/ceremonies/{cid}/shares", json={"member_index": seat, "share": share})


def test_full_unlock_flow():
    with TestClient(app) as client:
        data = make_vault(client)
        vault, shares = data["vault"], data["shares"]
        assert len(shares) == 5 and vault["k"] == 3
        listing = client.get(f"/api/vaults/{vault['id']}").json()["vault"]
        assert "ciphertext" not in listing and "share" not in str(listing["members"])

        c = open_ceremony(client, vault["id"])["ceremony"]
        tokens = []
        with client.websocket_connect(f"/ws/ceremonies/{c['id']}") as ws:
            assert ws.receive_json()["type"] == "state"
            for s in (shares[0], shares[2], shares[4]):
                r = submit(client, c["id"], s["index"], s["share"])
                assert r.status_code == 200, r.text
                tokens.append(r.json()["participant_token"])
            states = [ws.receive_json()["ceremony"]["status"] for _ in range(5)]
            assert "complete" in states

        assert client.get(f"/api/ceremonies/{c['id']}/result").status_code == 403
        res = client.get(f"/api/ceremonies/{c['id']}/result", headers={"x-ceremony-token": tokens[0]})
        assert res.status_code == 200 and res.json()["plaintext"] == "launch codes: 0417-2290"


def test_forged_share_rejected_and_lockout():
    with TestClient(app) as client:
        data = make_vault(client)
        vault, shares = data["vault"], data["shares"]
        c = open_ceremony(client, vault["id"])["ceremony"]
        good = shares[0]["share"]
        # forge: change value but recompute checksum so it passes the format check
        from app.crypto import shamir_core
        p = shamir_core.decode_share(good)
        forged_val = bytes([p.share.value[0] ^ 0xFF]) + p.share.value[1:]
        forged = shamir_core.encode_share(p.vault_id, p.epoch, shamir_core.Share(p.share.index, forged_val))
        r = submit(client, c["id"], 1, forged)
        assert r.status_code == 400 and r.json()["code"] == "forged"
        r = submit(client, c["id"], 2, shares[0]["share"])
        assert r.json()["code"] == "wrong_seat"
        for _ in range(3):
            submit(client, c["id"], 1, forged)
        state = client.get(f"/api/ceremonies/{c['id']}").json()["ceremony"]
        assert state["status"] == "locked"
        assert submit(client, c["id"], 1, good).status_code == 409


def test_typo_does_not_count_as_attack():
    with TestClient(app) as client:
        data = make_vault(client)
        c = open_ceremony(client, data["vault"]["id"])["ceremony"]
        r = submit(client, c["id"], 1, data["shares"][0]["share"][:-1] + "x")
        assert r.json()["code"] in ("checksum", "format")
        assert client.get(f"/api/ceremonies/{c['id']}").json()["ceremony"]["failed_attempts"] == 0


def test_rotation_revokes_old_shares():
    with TestClient(app) as client:
        data = make_vault(client, secret="rotate me")
        vault, shares = data["vault"], data["shares"]
        new_members = MEMBERS[:4] + ["Zainab Malik"]
        opened = open_ceremony(client, vault["id"], purpose="rotate", rekey={"members": new_members, "k": 3})
        cid, dealer = opened["ceremony"]["id"], opened["dealer_token"]
        for s in shares[:3]:
            assert submit(client, cid, s["index"], s["share"]).status_code == 200
        res = client.get(f"/api/ceremonies/{cid}/result", headers={"x-ceremony-token": dealer})
        assert res.status_code == 200
        new_shares = res.json()["shares"]
        assert res.json()["vault"]["epoch"] == 2
        assert client.get(f"/api/ceremonies/{cid}/result", headers={"x-ceremony-token": dealer}).status_code == 410

        c2 = open_ceremony(client, vault["id"])["ceremony"]
        r = submit(client, c2["id"], 1, shares[0]["share"])
        assert r.json()["code"] == "revoked"
        toks = [submit(client, c2["id"], s["index"], s["share"]).json()["participant_token"] for s in new_shares[2:5]]
        res = client.get(f"/api/ceremonies/{c2['id']}/result", headers={"x-ceremony-token": toks[0]})
        assert res.json()["plaintext"] == "rotate me"


def test_validation_and_headers():
    with TestClient(app) as client:
        r = client.post("/api/vaults", json={"name": "x", "secret": "s", "members": ["a", "a"], "threshold": 2})
        assert r.status_code == 400 and r.json()["code"] == "members"
        r = client.post("/api/vaults", json={"name": "x", "secret": "s", "members": ["a", "b"], "threshold": 3})
        assert r.status_code == 400
        h = client.get("/api/health").headers
        assert h["x-frame-options"] == "DENY" and "default-src 'self'" in h["content-security-policy"]


def test_lab_endpoints():
    with TestClient(app) as client:
        r = client.post("/api/lab/threshold", json={"secret": 42, "k": 3, "n": 5, "revealed": 2}).json()
        assert r["candidates"] == 257 and not r["recovered"]
        r = client.post("/api/lab/threshold", json={"secret": 42, "k": 3, "n": 5, "revealed": 3}).json()
        assert r["recovered_secret"] == 42
        r = client.post("/api/lab/malicious", json={"verified": False, "cheater_seat": 2}).json()
        assert r["outcome"] == "decrypt_failed" and r["reconstructed_key_fp"] != r["true_key_fp"]
        r = client.post("/api/lab/malicious", json={"verified": True, "cheater_seat": 2}).json()
        assert r["outcome"] == "decrypted" and r["reconstructed_key_fp"] == r["true_key_fp"]
        r = client.post("/api/lab/weak-rng", json={"secure": False, "window": 120}).json()
        assert r["found"] is not None
        r = client.post("/api/lab/weak-rng", json={"secure": True, "window": 120}).json()
        assert r["found"] is None
        r = client.post("/api/lab/timing", json={"constant_time": False, "positions": 2}).json()
        assert r["recovered_bytes"] >= 1
