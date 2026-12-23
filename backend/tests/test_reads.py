from fastapi.testclient import TestClient
from app.main import app, settings


def test_reads_need_a_key_and_viewer_cannot_write(monkeypatch):
    client = TestClient(app)
    monkeypatch.setattr(settings, "manager_key", "m")
    monkeypatch.setattr(settings, "viewer_key", "v")
    assert client.get("/api/employees/").status_code == 401
    assert client.post("/api/rosters/generate", json={}, headers={"x-api-key": "v"}).status_code == 401