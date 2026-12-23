import hashlib, hmac, secrets, time
from datetime import datetime
from argon2 import PasswordHasher
from argon2.exceptions import VerificationError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy import DateTime, ForeignKey, String, delete, func, select
from sqlalchemy.orm import Mapped, Session, mapped_column
from starlette.concurrency import run_in_threadpool
from app.core.config import settings
from app.db.base import Base

ph = PasswordHasher()
DUMMY = ph.hash("not-a-real-password")
router = APIRouter(tags=["Auth"])

class AppUser(Base):
    __tablename__ = "app_users"
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True)
    full_name: Mapped[str] = mapped_column(String(150))
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(10), default="viewer")
    is_active: Mapped[bool] = mapped_column(default=True)
    failed: Mapped[int] = mapped_column(default=0)
    locked_until: Mapped[int] = mapped_column(default=0)
    reset_hash: Mapped[str | None] = mapped_column(String(64))
    reset_expires: Mapped[int] = mapped_column(default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())
    last_login: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

class AppSession(Base):
    __tablename__ = "app_sessions"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("app_users.id", ondelete="CASCADE"))
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires: Mapped[int]
    remember: Mapped[bool]

def open_session():
    from app.db.database import SessionLocal
    return SessionLocal()

def db_dep():
    db = open_session()
    try:
        yield db
    finally:
        db.close()

digest = lambda s: hashlib.sha256(s.encode()).hexdigest()

def sign(sid, exp):
    if len(settings.auth_secret) < 32:
        raise RuntimeError("AUTH_SECRET must be at least 32 characters")
    return hmac.new(settings.auth_secret.encode(), f"{sid}.{exp}".encode(), "sha256").hexdigest()

def access_token(sid, minutes=15):
    exp = int(time.time()) + minutes * 60
    return f"{sid}.{exp}.{sign(sid, exp)}"

def lookup(header):
    try:
        sid, exp, sig = header.removeprefix("Bearer ").split(".")
        if int(exp) < time.time() or not hmac.compare_digest(sig.encode(), sign(int(sid), int(exp)).encode()):
            return None
    except ValueError:
        return None
    with open_session() as db:
        s = db.get(AppSession, int(sid))
        u = db.get(AppUser, s.user_id) if s and s.expires > time.time() else None
        return public(u) if u and u.is_active else None

def public(u):
    return {"id": u.id, "email": u.email, "full_name": u.full_name, "role": u.role, "is_active": u.is_active}

OPEN = {"/", "/api/health", "/api/auth/login", "/api/auth/refresh", "/api/auth/logout", "/api/auth/reset"}

async def guard(request: Request, call_next):
    path = request.url.path.rstrip("/") or "/"
    if request.method == "OPTIONS":
        return await call_next(request)
    # A custom header forces a CORS preflight, which blocks cross-site form posts.
    if path.startswith("/api/auth/") and request.method == "POST" and request.headers.get("x-orbital") != "1":
        return JSONResponse({"detail": "Missing request header."}, 403)
    if path in OPEN:
        return await call_next(request)
    user = await run_in_threadpool(lookup, request.headers.get("authorization", ""))
    if not user:
        return JSONResponse({"detail": "Please sign in."}, 401)
    admin_only = path.startswith("/api/users")
    write = request.method not in ("GET", "HEAD") and path != "/api/auth/me"
    if (admin_only and user["role"] != "admin") or (write and user["role"] not in ("manager", "admin")):
        return JSONResponse({"detail": "You don't have permission to do that."}, 403)
    request.state.user = user
    return await call_next(request)

class Login(BaseModel):
    email: str
    password: str = Field(max_length=128)
    remember: bool = False

def issue(db, response, user, remember, session=None):
    raw = secrets.token_urlsafe(32)
    life = 30 * 86400 if remember else 12 * 3600
    session = session or AppSession(user_id=user.id, remember=remember)
    session.token_hash, session.expires = digest(raw), int(time.time()) + life
    db.add(session)
    db.commit()
    secure = settings.frontend_origin.startswith("https")
    response.set_cookie("orbital_refresh", raw, httponly=True, secure=secure, path="/api/auth",
                        samesite="none" if secure else "lax", max_age=life if remember else None)
    return {"access_token": access_token(session.id), "user": public(user)}

def current(request, db):
    raw = request.cookies.get("orbital_refresh", "")
    return db.scalar(select(AppSession).where(AppSession.token_hash == digest(raw)))

@router.post("/auth/login")
def login(body: Login, response: Response, db: Session = Depends(db_dep)):
    u = db.scalar(select(AppUser).where(AppUser.email == body.email.strip().lower()))
    if u and u.locked_until > time.time():
        raise HTTPException(429, "Too many attempts. Try again in 15 minutes.")
    try:
        ph.verify(u.password_hash if u else DUMMY, body.password)
        ok = bool(u and u.is_active)
    except VerificationError:
        ok = False
    if not ok:
        if u:
            u.failed += 1
            if u.failed >= 5:
                u.failed, u.locked_until = 0, int(time.time()) + 900
            db.commit()
        raise HTTPException(401, "Email or password is incorrect.")
    u.failed, u.last_login = 0, func.now()
    return issue(db, response, u, body.remember)

@router.post("/auth/refresh")
def refresh(request: Request, response: Response, db: Session = Depends(db_dep)):
    s = current(request, db)
    u = db.get(AppUser, s.user_id) if s and s.expires > time.time() else None
    if not u or not u.is_active:
        raise HTTPException(401, "Please sign in.")
    return issue(db, response, u, s.remember, s)

@router.post("/auth/logout")
def logout(request: Request, response: Response, db: Session = Depends(db_dep)):
    if s := current(request, db):
        db.delete(s)
        db.commit()
    response.delete_cookie("orbital_refresh", path="/api/auth")
    return {"ok": True}

@router.get("/auth/me")
def me(request: Request):
    return request.state.user

class Reset(BaseModel):
    token: str
    password: str = Field(min_length=12, max_length=128)

@router.post("/auth/reset")
def reset(body: Reset, db: Session = Depends(db_dep)):
    u = db.scalar(select(AppUser).where(AppUser.reset_hash == digest(body.token)))
    if not u or u.reset_expires < time.time():
        raise HTTPException(400, "This reset link is invalid or expired.")
    u.password_hash, u.reset_hash, u.locked_until = ph.hash(body.password), None, 0
    db.execute(delete(AppSession).where(AppSession.user_id == u.id))
    db.commit()
    return {"ok": True}

class NewUser(BaseModel):
    email: str = Field(pattern=r"^\s*[^@\s]+@[^@\s]+\.[^@\s]+\s*$")
    full_name: str = Field(min_length=2, max_length=150)
    password: str = Field(min_length=12, max_length=128)
    role: str = Field(default="viewer", pattern="^(viewer|manager)$")

class Change(BaseModel):
    role: str | None = Field(default=None, pattern="^(viewer|manager)$")
    is_active: bool | None = None

@router.get("/users")
def users(db: Session = Depends(db_dep)):
    return [public(u) for u in db.scalars(select(AppUser).order_by(AppUser.id))]

@router.post("/users", status_code=201)
def add_user(body: NewUser, db: Session = Depends(db_dep)):
    email = body.email.strip().lower()
    if db.scalar(select(AppUser).where(AppUser.email == email)):
        raise HTTPException(409, "That email already exists.")
    u = AppUser(email=email, full_name=body.full_name, role=body.role, password_hash=ph.hash(body.password))
    db.add(u)
    db.commit()
    return public(u)

def target(db, user_id):
    u = db.get(AppUser, user_id)
    if not u or u.role == "admin":
        raise HTTPException(403, "Admin accounts cannot be changed here.")
    return u

@router.patch("/users/{user_id}")
def change(user_id: int, body: Change, db: Session = Depends(db_dep)):
    u = target(db, user_id)
    for k, v in body.model_dump(exclude_none=True).items():
        setattr(u, k, v)
    db.commit()
    return public(u)

@router.post("/users/{user_id}/reset-link")
def reset_link(user_id: int, db: Session = Depends(db_dep)):
    u, raw = target(db, user_id), secrets.token_urlsafe(32)
    u.reset_hash, u.reset_expires = digest(raw), int(time.time()) + 1800
    db.commit()
    return {"token": raw}