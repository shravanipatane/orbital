# Backwards-compatible imports. Use the single shared engine from database.py.
from app.db.database import engine, SessionLocal, get_db

__all__ = ["engine", "SessionLocal", "get_db"]
