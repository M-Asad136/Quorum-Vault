from concurrent.futures import ThreadPoolExecutor

from fastapi.testclient import TestClient

from app.main import app


def test_parallel_reads_and_writes():
    with TestClient(app) as client:
        r = client.post("/api/vaults", json={"name": "P", "secret": "s", "members": ["a", "b", "c"], "threshold": 2})
        vid = r.json()["vault"]["id"]

        def hit(i):
            if i % 3 == 0:
                return client.post(f"/api/vaults/{vid}/ceremonies", json={"purpose": "unlock"}).status_code
            if i % 3 == 1:
                return client.get(f"/api/vaults/{vid}/audit").status_code
            return client.get(f"/api/vaults/{vid}").status_code

        with ThreadPoolExecutor(8) as ex:
            codes = list(ex.map(hit, range(60)))
        assert set(codes) == {200}
