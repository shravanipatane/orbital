from fastapi.testclient import TestClient
from app.main import app, settings


def test_writes_need_manager_key(monkeypatch):
    client = TestClient(app)
    monkeypatch.setattr(settings, "manager_key", "")
    assert client.post("/api/rosters/generate", json={}).status_code == 401
    monkeypatch.setattr(settings, "manager_key", "k")
    assert client.post("/api/rosters/generate", json={}, headers={"x-api-key": "no"}).status_code == 401
    assert client.post("/api/rosters/generate", json={}, headers={"x-api-key": "k"}).status_code == 422