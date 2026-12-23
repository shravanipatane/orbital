import pytest
from fastapi import HTTPException
import app.models as m
from app.api.routes.admin import edit, remove


def test_edit_validates_and_remove_deactivates(db):
    edit("brands", 1, {"name": "New name", "code": "BB"}, db)
    assert db.get(m.Brand, 1).name == "New name"
    with pytest.raises(HTTPException):
        edit("allocations", 1, {"allocation_percent": 500}, db)
    remove("employees", 1, db)
    assert db.get(m.Employee, 1).is_active is False