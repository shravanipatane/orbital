import time
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from app import auth
from app.main import app, settings

PW, H = "correct-horse-battery", {"x-orbital": "1"}

@pytest.fixture
def env(monkeypatch):
    engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
    auth.Base.metadata.create_all(engine)
    monkeypatch.setattr(auth, "open_session", lambda: Session(engine))
    monkeypatch.setattr(settings, "auth_secret", "x" * 40)
    monkeypatch.setattr(settings, "frontend_origin", "http://localhost:5173")
    with Session(engine) as db:
        for role in ("viewer", "manager", "admin"):
            db.add(auth.AppUser(email=f"{role}@t.io", full_name=role, role=role, password_hash=auth.ph.hash(PW)))
        db.commit()
    return engine

def signin(role, password=PW):
    c = TestClient(app)
    r = c.post("/api/auth/login", json={"email": f"{role}@t.io", "password": password}, headers=H)
    if r.status_code == 200:
        c.headers["authorization"] = "Bearer " + r.json()["access_token"]
    return c, r

def test_login_and_roles(env):
    assert TestClient(app).get("/api/rosters").status_code == 401
    assert signin("viewer", "wrong-password")[1].status_code == 401
    viewer, manager, admin = (signin(r)[0] for r in ("viewer", "manager", "admin"))
    assert viewer.get("/api/auth/me").json()["role"] == "viewer"
    assert viewer.post("/api/rosters/generate", json={}).status_code == 403
    assert manager.post("/api/rosters/generate", json={}).status_code == 422
    assert manager.get("/api/users").status_code == 403
    assert admin.get("/api/users").status_code == 200
    assert admin.patch("/api/users/1", json={"role": "admin"}).status_code == 422

def test_tokens_logout_inactive_reset(env):
    c, r = signin("viewer")
    c.headers["authorization"] = "Bearer " + auth.access_token(1, minutes=-1)
    assert c.get("/api/auth/me").status_code == 401
    assert c.post("/api/auth/refresh", headers=H).status_code == 200
    bad = TestClient(app, cookies={"orbital_refresh": "nope"})
    assert bad.post("/api/auth/refresh", headers=H).status_code == 401
    c, r = signin("manager")
    assert c.post("/api/auth/logout", headers=H).status_code == 200
    assert c.get("/api/auth/me").status_code == 401
    with Session(env) as db:
        u = db.scalar(select(auth.AppUser).where(auth.AppUser.role == "viewer"))
        u.is_active, u.reset_hash, u.reset_expires = False, auth.digest("old"), int(time.time()) - 1
        db.commit()
    assert signin("viewer")[1].status_code == 401
    body = {"token": "old", "password": "another-long-password"}
    assert TestClient(app).post("/api/auth/reset", json=body, headers=H).status_code == 400