import getpass, os
from sqlalchemy import select, text
from app.auth import AppSession, AppUser, ph
from app.db.base import Base
from app.db.database import SessionLocal, engine

Base.metadata.create_all(engine, tables=[AppUser.__table__, AppSession.__table__])
if engine.dialect.name == "postgresql":
    with engine.begin() as c:  # block Supabase's public API from these tables
        for t in ("app_users", "app_sessions"):
            c.execute(text(f"ALTER TABLE {t} ENABLE ROW LEVEL SECURITY"))
with SessionLocal() as db:
    if db.scalar(select(AppUser).where(AppUser.role == "admin")):
        raise SystemExit("An admin already exists. Nothing changed.")
    email = (os.getenv("ADMIN_EMAIL") or input("Admin email: ")).strip().lower()
    password = os.getenv("ADMIN_PASSWORD") or getpass.getpass("Password (12+ characters, hidden): ")
    if "@" not in email or len(password) < 12:
        raise SystemExit("Invalid email or password too short.")
    db.add(AppUser(email=email, full_name="Administrator", role="admin", password_hash=ph.hash(password)))
    db.commit()
    print("Admin created.")