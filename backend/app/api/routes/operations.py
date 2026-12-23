from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.db.database import get_db
from app.models.employee import Employee
from app.models.pod import Pod
from app.models.operations import (
    Brand, Process, PodLead, BrandProcess, EmployeeAllocation,
    OperatingRule, StaffingRequirement, EmployeeWeeklyOff,
    LeaveRequest, PublicHoliday, CompOff, EmployeeOffPreference,
)
from app.schemas.operations import (
    BrandCreate, BrandOut, ProcessCreate, ProcessOut, PodLeadCreate, PodLeadOut, AllocationUpdate,
    BrandProcessCreate, BrandProcessOut, AllocationCreate, AllocationOut,
    CompOffApprove, OperatingRuleCreate, OperatingRuleOut, StaffingCreate, StaffingOut,
    WeeklyOffCreate, WeeklyOffOut, LeaveCreate, LeaveStatusUpdate, LeaveOut,
    HolidayCreate, HolidayOut, CompOffCreate, CompOffOut,
)

router = APIRouter(tags=["Workforce configuration"])


def commit_or_conflict(db: Session, message: str):
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail=message)


@router.post("/brands", response_model=BrandOut, status_code=201)
def create_brand(payload: BrandCreate, db: Session = Depends(get_db)):
    item = Brand(**payload.model_dump())
    db.add(item); commit_or_conflict(db, "Brand name or code already exists.")
    db.refresh(item); return item


@router.get("/brands", response_model=list[BrandOut])
def list_brands(active_only: bool = True, db: Session = Depends(get_db)):
    q = select(Brand).order_by(Brand.name)
    if active_only: q = q.where(Brand.is_active.is_(True))
    return db.scalars(q).all()


@router.post("/processes", response_model=ProcessOut, status_code=201)
def create_process(payload: ProcessCreate, db: Session = Depends(get_db)):
    item = Process(**payload.model_dump())
    db.add(item); commit_or_conflict(db, "Process name or code already exists.")
    db.refresh(item); return item


@router.get("/processes", response_model=list[ProcessOut])
def list_processes(active_only: bool = True, db: Session = Depends(get_db)):
    q = select(Process).order_by(Process.name)
    if active_only: q = q.where(Process.is_active.is_(True))
    return db.scalars(q).all()


@router.post("/pod-leads", response_model=PodLeadOut, status_code=201)
def assign_pod_lead(payload: PodLeadCreate, db: Session = Depends(get_db)):
    if not db.get(Pod, payload.pod_id): raise HTTPException(404, "Pod not found.")
    employee = db.get(Employee, payload.employee_id)
    if not employee or not employee.is_active: raise HTTPException(404, "Active employee not found.")
    item = PodLead(**payload.model_dump())
    db.add(item); commit_or_conflict(db, "This pod already has a lead.")
    db.refresh(item); return item


@router.get("/pod-leads", response_model=list[PodLeadOut])
def list_pod_leads(db: Session = Depends(get_db)):
    return db.scalars(select(PodLead).order_by(PodLead.pod_id)).all()


@router.post("/brand-processes", response_model=BrandProcessOut, status_code=201)
def create_brand_process(payload: BrandProcessCreate, db: Session = Depends(get_db)):
    if not db.get(Brand, payload.brand_id): raise HTTPException(404, "Brand not found.")
    if not db.get(Process, payload.process_id): raise HTTPException(404, "Process not found.")
    item = BrandProcess(**payload.model_dump())
    db.add(item); commit_or_conflict(db, "This brand-process combination already exists.")
    db.refresh(item); return item


@router.get("/brand-processes", response_model=list[BrandProcessOut])
def list_brand_processes(db: Session = Depends(get_db)):
    return db.scalars(select(BrandProcess).order_by(BrandProcess.brand_id)).all()


@router.post("/allocations", response_model=AllocationOut, status_code=201)
def create_allocation(payload: AllocationCreate, db: Session = Depends(get_db)):
    if not db.get(Employee, payload.employee_id): raise HTTPException(404, "Employee not found.")
    if not db.get(BrandProcess, payload.brand_process_id): raise HTTPException(404, "Brand-process combination not found.")
    if payload.valid_from and payload.valid_until and payload.valid_until < payload.valid_from:
        raise HTTPException(422, "valid_until cannot be earlier than valid_from.")
    item = EmployeeAllocation(**payload.model_dump())
    db.add(item); commit_or_conflict(db, "This employee is already allocated to this brand-process.")
    db.refresh(item); return item


@router.get("/allocations", response_model=list[AllocationOut])
def list_allocations(employee_id: int | None = None, brand_process_id: int | None = None, db: Session = Depends(get_db)):
    q = select(EmployeeAllocation).order_by(EmployeeAllocation.id)
    if employee_id is not None: q = q.where(EmployeeAllocation.employee_id == employee_id)
    if brand_process_id is not None: q = q.where(EmployeeAllocation.brand_process_id == brand_process_id)
    return db.scalars(q).all()


@router.post("/operating-rules", response_model=OperatingRuleOut, status_code=201)
def create_operating_rule(payload: OperatingRuleCreate, db: Session = Depends(get_db)):
    if not db.get(BrandProcess, payload.brand_process_id): raise HTTPException(404, "Brand-process combination not found.")
    item = OperatingRule(**payload.model_dump())
    db.add(item); commit_or_conflict(db, "An operating rule already exists for this brand-process.")
    db.refresh(item); return item


@router.get("/operating-rules", response_model=list[OperatingRuleOut])
def list_operating_rules(db: Session = Depends(get_db)):
    return db.scalars(select(OperatingRule).order_by(OperatingRule.id)).all()


@router.post("/staffing-requirements", response_model=StaffingOut, status_code=201)
def create_staffing_requirement(payload: StaffingCreate, db: Session = Depends(get_db)):
    if not db.get(BrandProcess, payload.brand_process_id): raise HTTPException(404, "Brand-process combination not found.")
    item = StaffingRequirement(**payload.model_dump())
    db.add(item); commit_or_conflict(db, "A staffing requirement already exists for this day and brand-process.")
    db.refresh(item); return item


@router.get("/staffing-requirements", response_model=list[StaffingOut])
def list_staffing_requirements(db: Session = Depends(get_db)):
    return db.scalars(select(StaffingRequirement).order_by(StaffingRequirement.brand_process_id)).all()


@router.post("/weekly-offs", response_model=WeeklyOffOut, status_code=201)
def create_weekly_off(payload: WeeklyOffCreate, db: Session = Depends(get_db)):
    if not db.get(Employee, payload.employee_id): raise HTTPException(404, "Employee not found.")
    item = EmployeeWeeklyOff(**payload.model_dump())
    db.add(item); commit_or_conflict(db, "Weekly off already exists for this employee and weekday.")
    db.refresh(item); return item


@router.get("/weekly-offs", response_model=list[WeeklyOffOut])
def list_weekly_offs(employee_id: int | None = None, db: Session = Depends(get_db)):
    q = select(EmployeeWeeklyOff).order_by(EmployeeWeeklyOff.employee_id)
    if employee_id is not None: q = q.where(EmployeeWeeklyOff.employee_id == employee_id)
    return db.scalars(q).all()


@router.post("/off-preferences", response_model=WeeklyOffOut, status_code=201)
def create_off_preference(payload: WeeklyOffCreate, db: Session = Depends(get_db)):
    if not db.get(Employee, payload.employee_id): raise HTTPException(404, "Employee not found.")
    item = EmployeeOffPreference(**payload.model_dump())
    db.add(item); commit_or_conflict(db, "Preference already exists for this employee and weekday.")
    db.refresh(item); return item


@router.get("/off-preferences", response_model=list[WeeklyOffOut])
def list_off_preferences(db: Session = Depends(get_db)):
    return db.scalars(select(EmployeeOffPreference).order_by(EmployeeOffPreference.employee_id)).all()


@router.post("/leaves", response_model=LeaveOut, status_code=201)
def create_leave(payload: LeaveCreate, db: Session = Depends(get_db)):
    if not db.get(Employee, payload.employee_id): raise HTTPException(404, "Employee not found.")
    if payload.end_date < payload.start_date: raise HTTPException(422, "end_date cannot be before start_date.")
    item = LeaveRequest(**payload.model_dump())
    db.add(item); db.commit(); db.refresh(item); return item


@router.get("/leaves", response_model=list[LeaveOut])
def list_leaves(employee_id: int | None = None, status_filter: str | None = None, db: Session = Depends(get_db)):
    q = select(LeaveRequest).order_by(LeaveRequest.start_date)
    if employee_id is not None: q = q.where(LeaveRequest.employee_id == employee_id)
    if status_filter: q = q.where(LeaveRequest.status == status_filter.upper())
    return db.scalars(q).all()


@router.patch("/leaves/{leave_id}", response_model=LeaveOut)
def update_leave_status(leave_id: int, payload: LeaveStatusUpdate, db: Session = Depends(get_db)):
    item = db.get(LeaveRequest, leave_id)
    if not item: raise HTTPException(404, "Leave request not found.")
    item.status = payload.status
    db.commit(); db.refresh(item); return item


@router.post("/holidays", response_model=HolidayOut, status_code=201)
def create_holiday(payload: HolidayCreate, db: Session = Depends(get_db)):
    item = PublicHoliday(**payload.model_dump())
    db.add(item); commit_or_conflict(db, "Holiday already exists for this date and region.")
    db.refresh(item); return item


@router.get("/holidays", response_model=list[HolidayOut])
def list_holidays(region: str = "DEFAULT", db: Session = Depends(get_db)):
    return db.scalars(select(PublicHoliday).where(PublicHoliday.region == region).order_by(PublicHoliday.holiday_date)).all()


@router.post("/comp-offs", response_model=CompOffOut, status_code=201)
def create_comp_off(payload: CompOffCreate, db: Session = Depends(get_db)):
    if not db.get(Employee, payload.employee_id): raise HTTPException(404, "Employee not found.")
    if payload.expires_on and payload.expires_on < payload.earned_on:
        raise HTTPException(422, "expires_on cannot be before earned_on.")
    item = CompOff(**payload.model_dump())
    db.add(item); db.commit(); db.refresh(item); return item


@router.get("/comp-offs", response_model=list[CompOffOut])
def list_comp_offs(employee_id: int | None = None, db: Session = Depends(get_db)):
    q = select(CompOff).order_by(CompOff.earned_on)
    if employee_id is not None: q = q.where(CompOff.employee_id == employee_id)
    return db.scalars(q).all()


@router.post("/comp-offs/{comp_off_id}/approve", response_model=CompOffOut)
def approve_comp_off(comp_off_id: int, payload: CompOffApprove, db: Session = Depends(get_db)):
    item = db.get(CompOff, comp_off_id)
    if not item: raise HTTPException(404, "Comp-off not found.")
    if item.status != "AVAILABLE": raise HTTPException(409, f"Comp-off is already {item.status}.")
    if payload.used_on < item.earned_on: raise HTTPException(422, "Cannot be used before it was earned.")
    if item.expires_on and payload.used_on > item.expires_on: raise HTTPException(422, "Comp-off has expired by that date.")
    item.status, item.used_on = "USED", payload.used_on
    db.commit(); db.refresh(item); return item


@router.patch("/allocations/{allocation_id}", response_model=AllocationOut)
def update_allocation(allocation_id: int, payload: AllocationUpdate, db: Session = Depends(get_db)):
    item = db.get(EmployeeAllocation, allocation_id)
    if not item:
        raise HTTPException(404, "Allocation not found.")
    updates = payload.model_dump(exclude_unset=True)
    valid_from = updates.get("valid_from", item.valid_from)
    valid_until = updates.get("valid_until", item.valid_until)
    if valid_from and valid_until and valid_until < valid_from:
        raise HTTPException(422, "valid_until cannot be earlier than valid_from.")
    for key, value in updates.items():
        setattr(item, key, value)
    db.commit()
    db.refresh(item)
    return item


@router.delete("/allocations/{allocation_id}", status_code=204)
def deactivate_allocation(allocation_id: int, db: Session = Depends(get_db)):
    item = db.get(EmployeeAllocation, allocation_id)
    if not item:
        raise HTTPException(404, "Allocation not found.")
    # Keep historical references; mark inactive instead of physically deleting.
    item.is_active = False
    db.commit()
    return None
