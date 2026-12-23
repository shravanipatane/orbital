from fastapi import APIRouter, Depends, HTTPException
from pydantic import ValidationError
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from app.db.database import get_db
from app import models as m
from app.schemas import operations as s
from app.schemas.employee import EmployeeCreate
from app.schemas.pod import PodCreate

router = APIRouter(prefix="/admin", tags=["Editing"])
TYPES = {
    "employees": (m.Employee, EmployeeCreate), "pods": (m.Pod, PodCreate),
    "pod-leads": (m.PodLead, s.PodLeadCreate), "brands": (m.Brand, s.BrandCreate),
    "processes": (m.Process, s.ProcessCreate), "brand-processes": (m.BrandProcess, s.BrandProcessCreate),
    "allocations": (m.EmployeeAllocation, s.AllocationCreate),
    "operating-rules": (m.OperatingRule, s.OperatingRuleCreate),
    "staffing-requirements": (m.StaffingRequirement, s.StaffingCreate),
    "weekly-offs": (m.EmployeeWeeklyOff, s.WeeklyOffCreate), "holidays": (m.PublicHoliday, s.HolidayCreate),
    "off-preferences": (m.EmployeeOffPreference, s.WeeklyOffCreate),
}
DELETABLE = {"pod-leads", "staffing-requirements", "weekly-offs", "holidays", "off-preferences"}


def find(db, kind, item_id):
    if kind not in TYPES or not (row := db.get(TYPES[kind][0], item_id)):
        raise HTTPException(404, "Record not found.")
    return row


@router.patch("/{kind}/{item_id}")
def edit(kind: str, item_id: int, body: dict, db: Session = Depends(get_db)):
    row = find(db, kind, item_id)
    fields = TYPES[kind][1].model_fields
    allowed = set(fields) | ({"is_active"} if hasattr(row, "is_active") else set())
    if set(body) - allowed:
        raise HTTPException(422, "Unknown field.")
    try:
        data = TYPES[kind][1](**{f: body.get(f, getattr(row, f, None)) for f in fields}).model_dump()
    except ValidationError as exc:
        raise HTTPException(422, exc.errors()[0]["msg"])
    for a, b in (("valid_from", "valid_until"), ("effective_from", "effective_until"), ("assigned_from", "assigned_until")):
        if data.get(a) and data.get(b) and data[b] < data[a]:
            raise HTTPException(422, "End date is before start date.")
    if "is_active" in body:
        if not isinstance(body["is_active"], bool):
            raise HTTPException(422, "is_active must be true or false.")
        data["is_active"] = body["is_active"]
    for name, value in data.items():
        setattr(row, name, value)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "Duplicate or invalid value.")
    return {"ok": True}


@router.delete("/{kind}/{item_id}")
def remove(kind: str, item_id: int, db: Session = Depends(get_db)):
    row = find(db, kind, item_id)
    if hasattr(row, "is_active"):
        row.is_active = False
    elif kind in DELETABLE:
        db.delete(row)
    else:
        raise HTTPException(409, "This record can only be edited.")
    db.commit()
    return {"ok": True}