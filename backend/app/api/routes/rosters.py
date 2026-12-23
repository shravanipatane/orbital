from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.models.roster import Roster, RosterAssignment, RosterConflict
from app.models.operations import EmployeeAllocation
from app.models.backup import BackupRecommendation
from app.schemas.roster import (
    GenerateRosterRequest, RosterOut, AssignmentOut, AssignmentCreate, ConflictOut,
)
from app.schemas.backup import BackupRecommendationOut, BackupDecision
from app.scheduler.engine import (
    generate_monthly_roster, validate_roster, coverage_report, _is_operating_day, _unavailable,
)
from app.services.backup_service import recommend_backups, approve_backup, reject_backup, _load_context

router = APIRouter(prefix="/rosters", tags=["Roster scheduling"])


@router.post("/generate", response_model=RosterOut, status_code=201)
def generate(payload: GenerateRosterRequest, db: Session = Depends(get_db)):
    try:
        return generate_monthly_roster(db, payload.year, payload.month, payload.replace_existing)
    except ValueError as exc:
        raise HTTPException(409, str(exc))


@router.get("", response_model=list[RosterOut])
def list_rosters(year: int | None = None, month: int | None = None, db: Session = Depends(get_db)):
    query = select(Roster).order_by(Roster.year.desc(), Roster.month.desc(), Roster.version.desc())
    if year is not None:
        query = query.where(Roster.year == year)
    if month is not None:
        query = query.where(Roster.month == month)
    return db.scalars(query).all()


@router.get("/{roster_id}", response_model=RosterOut)
def get_roster(roster_id: int, db: Session = Depends(get_db)):
    item = db.get(Roster, roster_id)
    if not item:
        raise HTTPException(404, "Roster not found.")
    return item


@router.get("/{roster_id}/assignments", response_model=list[AssignmentOut])
def list_assignments(roster_id: int, db: Session = Depends(get_db)):
    if not db.get(Roster, roster_id):
        raise HTTPException(404, "Roster not found.")
    return db.scalars(
        select(RosterAssignment)
        .where(RosterAssignment.roster_id == roster_id)
        .order_by(RosterAssignment.work_date, RosterAssignment.brand_process_id)
    ).all()


@router.get("/{roster_id}/conflicts", response_model=list[ConflictOut])
def list_conflicts(roster_id: int, db: Session = Depends(get_db)):
    if not db.get(Roster, roster_id):
        raise HTTPException(404, "Roster not found.")
    return db.scalars(
        select(RosterConflict)
        .where(RosterConflict.roster_id == roster_id)
        .order_by(RosterConflict.work_date)
    ).all()


@router.post("/{roster_id}/assignments", response_model=AssignmentOut, status_code=201)
def add_assignment(roster_id: int, payload: AssignmentCreate, db: Session = Depends(get_db)):
    roster = db.get(Roster, roster_id)
    if not roster:
        raise HTTPException(404, "Roster not found.")
    if payload.work_date.year != roster.year or payload.work_date.month != roster.month:
        raise HTTPException(422, "Assignment date must fall within the roster month.")
    allocation = db.scalar(select(EmployeeAllocation).where(
        EmployeeAllocation.employee_id == payload.employee_id,
        EmployeeAllocation.brand_process_id == payload.brand_process_id,
        EmployeeAllocation.is_active.is_(True),
    ))
    if not allocation:
        raise HTTPException(422, "Employee is not actively allocated to this brand-process. Use the backup recommendation approval workflow for cross-trained backups.")
    if (allocation.valid_from and payload.work_date < allocation.valid_from) or (allocation.valid_until and payload.work_date > allocation.valid_until):
        raise HTTPException(422, "Allocation is not valid on this date.")
    day = payload.work_date
    employees, _, bps, rules, _, offs, leaves, comps, holidays = _load_context(db, day)
    if payload.employee_id not in employees:
        raise HTTPException(422, "Employee is not active.")
    if payload.brand_process_id not in {bp.id for bp in bps}:
        raise HTTPException(422, "Brand-process is not active.")
    if not _is_operating_day(day, rules.get(payload.brand_process_id), day in holidays):
        raise HTTPException(422, "Brand-process is not operating on this date.")
    reason = _unavailable(db, payload.employee_id, day, offs, leaves, comps)
    if reason:
        raise HTTPException(422, f"Employee is unavailable: {reason}.")
    load = sum(db.scalars(select(RosterAssignment.allocation_percent).where(
        RosterAssignment.roster_id == roster_id, RosterAssignment.work_date == day,
        RosterAssignment.employee_id == payload.employee_id,
    )).all())
    if load + allocation.allocation_percent > 100:
        raise HTTPException(422, "Employee would exceed 100% workload on this date.")
    item = RosterAssignment(
        roster_id=roster_id, work_date=payload.work_date,
        brand_process_id=payload.brand_process_id, employee_id=payload.employee_id,
        allocation_percent=allocation.allocation_percent, source="MANUAL",
    )
    db.add(item)
    try:
        db.commit()
    except Exception:
        db.rollback()
        raise HTTPException(409, "Duplicate or invalid assignment.")
    db.refresh(item)
    validate_roster(db, roster_id)
    return item


@router.delete("/{roster_id}/assignments/{assignment_id}", status_code=204)
def remove_assignment(roster_id: int, assignment_id: int, db: Session = Depends(get_db)):
    item = db.scalar(select(RosterAssignment).where(
        RosterAssignment.id == assignment_id, RosterAssignment.roster_id == roster_id
    ))
    if not item:
        raise HTTPException(404, "Assignment not found.")
    db.delete(item)
    db.commit()
    validate_roster(db, roster_id)
    return None


@router.post("/{roster_id}/validate", response_model=RosterOut)
def revalidate(roster_id: int, db: Session = Depends(get_db)):
    try:
        roster, _ = validate_roster(db, roster_id)
        return roster
    except ValueError as exc:
        raise HTTPException(404, str(exc))


@router.post("/{roster_id}/backup-recommendations", response_model=list[BackupRecommendationOut])
def create_backup_recommendations(roster_id: int, db: Session = Depends(get_db)):
    try:
        return recommend_backups(db, roster_id)
    except ValueError as exc:
        raise HTTPException(404, str(exc))


@router.get("/{roster_id}/backup-recommendations", response_model=list[BackupRecommendationOut])
def list_backup_recommendations(
    roster_id: int, recommendation_status: str | None = None, db: Session = Depends(get_db)
):
    if not db.get(Roster, roster_id):
        raise HTTPException(404, "Roster not found.")
    query = select(BackupRecommendation).where(BackupRecommendation.roster_id == roster_id)
    if recommendation_status:
        status_value = recommendation_status.upper()
        if status_value not in {"PENDING", "APPROVED", "REJECTED"}:
            raise HTTPException(422, "Status must be PENDING, APPROVED, or REJECTED.")
        query = query.where(BackupRecommendation.status == status_value)
    return db.scalars(query.order_by(
        BackupRecommendation.work_date, BackupRecommendation.brand_process_id,
        BackupRecommendation.id,
    )).all()


@router.post("/{roster_id}/backup-recommendations/{recommendation_id}/approve",
             response_model=BackupRecommendationOut)
def approve_backup_recommendation(
    roster_id: int, recommendation_id: int, payload: BackupDecision,
    db: Session = Depends(get_db),
):
    try:
        result = approve_backup(db, roster_id, recommendation_id, payload.note)
        validate_roster(db, roster_id)
        return result
    except LookupError as exc:
        raise HTTPException(404, str(exc))
    except ValueError as exc:
        raise HTTPException(409, str(exc))


@router.post("/{roster_id}/backup-recommendations/{recommendation_id}/reject",
             response_model=BackupRecommendationOut)
def reject_backup_recommendation(
    roster_id: int, recommendation_id: int, payload: BackupDecision,
    db: Session = Depends(get_db),
):
    try:
        return reject_backup(db, roster_id, recommendation_id, payload.note)
    except LookupError as exc:
        raise HTTPException(404, str(exc))
    except ValueError as exc:
        raise HTTPException(409, str(exc))


@router.get("/{roster_id}/coverage")
def coverage(roster_id: int, db: Session = Depends(get_db)):
    try:
        return coverage_report(db, roster_id)
    except ValueError as exc:
        raise HTTPException(404, str(exc))


@router.post("/{roster_id}/publish", response_model=RosterOut)
def publish(roster_id: int, db: Session = Depends(get_db)):
    try:
        roster, conflicts = validate_roster(db, roster_id)
    except ValueError as exc:
        raise HTTPException(404, str(exc))
    if conflicts:
        raise HTTPException(409, f"Cannot publish: {len(conflicts)} unresolved conflict(s).")
    roster.status = "PUBLISHED"
    db.commit()
    db.refresh(roster)
    return roster


@router.get("/{roster_id}/export.csv")
def export_csv(roster_id: int, db: Session = Depends(get_db)):
    import csv, io
    from fastapi.responses import PlainTextResponse
    from app.models.employee import Employee
    from app.models.operations import Brand, BrandProcess, Process
    if not db.get(Roster, roster_id):
        raise HTTPException(404, "Roster not found.")
    people = {e.id: e for e in db.scalars(select(Employee)).all()}
    brands = {b.id: b.name for b in db.scalars(select(Brand)).all()}
    processes = {p.id: p.name for p in db.scalars(select(Process)).all()}
    work = {b.id: (brands.get(b.brand_id, ""), processes.get(b.process_id, ""))
            for b in db.scalars(select(BrandProcess)).all()}

    def safe(value):  # stop spreadsheets treating text as a formula
        return "'" + value if value[:1] in ("=", "+", "-", "@") else value

    out = io.StringIO()
    writer = csv.writer(out)
    writer.writerow(["date", "employee_code", "employee", "brand", "process", "allocation_percent", "source"])
    for a in list_assignments(roster_id, db):
        person = people.get(a.employee_id)
        brand, process = work.get(a.brand_process_id, ("", ""))
        writer.writerow([a.work_date, safe(person.employee_code if person else ""),
                         safe(person.full_name if person else ""), safe(brand), safe(process),
                         a.allocation_percent, a.source])
    return PlainTextResponse(out.getvalue(), media_type="text/csv")
