from datetime import date, datetime, timezone
from sqlalchemy import select, func
from sqlalchemy.orm import Session

from app.models.employee import Employee
from app.models.operations import (
    BrandProcess, EmployeeAllocation, EmployeeWeeklyOff, LeaveRequest,
    PublicHoliday, CompOff, OperatingRule, StaffingRequirement,
)
from app.models.roster import Roster, RosterAssignment, RosterConflict
from app.models.backup import BackupRecommendation
from app.scheduler.engine import (
    _in_effect, _is_operating_day, _staffing_for_day, _unavailable,
)


def _load_context(db: Session, day: date):
    employees = {
        e.id: e for e in db.scalars(
            select(Employee).where(Employee.is_active.is_(True))
        ).all()
    }
    allocations = db.scalars(
        select(EmployeeAllocation).where(EmployeeAllocation.is_active.is_(True))
    ).all()
    brand_processes = db.scalars(
        select(BrandProcess).where(BrandProcess.is_active.is_(True))
    ).all()
    rules = {r.brand_process_id: r for r in db.scalars(select(OperatingRule)).all()}
    staffing = {}
    for row in db.scalars(select(StaffingRequirement)).all():
        staffing.setdefault(row.brand_process_id, []).append(row)
    offs, leaves, comps = {}, {}, {}
    for row in db.scalars(select(EmployeeWeeklyOff)).all():
        offs.setdefault(row.employee_id, []).append(row)
    for row in db.scalars(select(LeaveRequest).where(LeaveRequest.status == "APPROVED")).all():
        leaves.setdefault(row.employee_id, []).append(row)
    for row in db.scalars(select(CompOff)).all():
        comps.setdefault(row.employee_id, []).append(row)
    holidays = {
        h.holiday_date for h in db.scalars(
            select(PublicHoliday).where(PublicHoliday.is_optional.is_(False))
        ).all()
    }
    return employees, allocations, brand_processes, rules, staffing, offs, leaves, comps, holidays


def recommend_backups(db: Session, roster_id: int):
    roster = db.get(Roster, roster_id)
    if not roster:
        raise ValueError("Roster not found.")

    assignments = db.scalars(
        select(RosterAssignment).where(RosterAssignment.roster_id == roster_id)
    ).all()
    by_day_employee = {}
    coverage = {}
    assigned_pairs = set()
    for assignment in assignments:
        key = (assignment.work_date, assignment.employee_id)
        by_day_employee[key] = by_day_employee.get(key, 0) + assignment.allocation_percent
        coverage[(assignment.work_date, assignment.brand_process_id)] = (
            coverage.get((assignment.work_date, assignment.brand_process_id), 0) + 1
        )
        assigned_pairs.add((assignment.work_date, assignment.brand_process_id, assignment.employee_id))

    employees, allocations, bps, rules, staffing, offs, leaves, comps, holidays = _load_context(
        db, date(roster.year, roster.month, 1)
    )
    bp_by_id = {bp.id: bp for bp in bps}
    allocations_by_employee = {}
    for allocation in allocations:
        allocations_by_employee.setdefault(allocation.employee_id, []).append(allocation)

    recommendations = []
    for day in sorted({date(roster.year, roster.month, d) for d in range(1, 32)
                       if d <= __import__("calendar").monthrange(roster.year, roster.month)[1]}):
        holiday = day in holidays
        for target in bps:
            rule = rules.get(target.id)
            if not _is_operating_day(day, rule, holiday):
                continue
            required = _staffing_for_day(staffing.get(target.id, []), day)
            gap = required - coverage.get((day, target.id), 0)
            if gap <= 0:
                continue

            candidates = {}
            for source_allocation in allocations:
                source_bp = bp_by_id.get(source_allocation.brand_process_id)
                if not source_bp or source_bp.process_id != target.process_id:
                    continue
                if source_bp.id == target.id:
                    continue
                if not _in_effect(source_allocation.valid_from, source_allocation.valid_until, day):
                    continue
                employee = employees.get(source_allocation.employee_id)
                if not employee:
                    continue
                if _unavailable(db, employee.id, day, offs, leaves, comps):
                    continue
                if (day, target.id, employee.id) in assigned_pairs:
                    continue
                current_load = by_day_employee.get((day, employee.id), 0)
                spare = 100 - current_load
                usable = min(source_allocation.allocation_percent, spare)
                if usable <= 0:
                    continue
                # A recommendation is only a temporary assignment; it never creates
                # or changes a permanent EmployeeAllocation.
                existing_target_allocation = any(
                    a.brand_process_id == target.id and a.employee_id == employee.id and a.is_active
                    for a in allocations
                )
                if existing_target_allocation:
                    continue
                old = candidates.get(employee.id)
                if old is None or usable > old[0]:
                    candidates[employee.id] = (usable, source_bp.id, employee)

            existing_recs = {
                r.employee_id: r for r in db.scalars(
                    select(BackupRecommendation).where(
                        BackupRecommendation.roster_id == roster_id,
                        BackupRecommendation.work_date == day,
                        BackupRecommendation.brand_process_id == target.id,
                    )
                ).all()
            }
            ranked = sorted(
                candidates.values(),
                key=lambda item: (-item[0], item[2].full_name.casefold()),
            )
            for usable, source_bp_id, employee in ranked[:max(gap, 3)]:
                if employee.id in existing_recs:
                    continue
                reason = (
                    f"Cross-trained on the same process through brand-process "
                    f"{source_bp_id}; available capacity on this date is {usable}% "
                    f"after existing roster assignments. Employee availability "
                    f"checks passed."
                )
                item = BackupRecommendation(
                    roster_id=roster_id,
                    work_date=day,
                    brand_process_id=target.id,
                    employee_id=employee.id,
                    source_brand_process_id=source_bp_id,
                    allocation_percent=usable,
                    status="PENDING",
                    reason=reason,
                )
                db.add(item)
                recommendations.append(item)

    db.commit()
    for item in recommendations:
        db.refresh(item)
    return recommendations


def approve_backup(db: Session, roster_id: int, recommendation_id: int, note: str | None = None):
    recommendation = db.scalar(
        select(BackupRecommendation).where(
            BackupRecommendation.id == recommendation_id,
            BackupRecommendation.roster_id == roster_id,
        )
    )
    if not recommendation:
        raise LookupError("Backup recommendation not found for this roster.")
    if recommendation.status != "PENDING":
        raise ValueError(f"Recommendation is {recommendation.status}; only PENDING recommendations can be approved.")

    roster = db.get(Roster, roster_id)
    if not roster:
        raise LookupError("Roster not found.")

    day = recommendation.work_date
    target = db.get(BrandProcess, recommendation.brand_process_id)
    employee = db.get(Employee, recommendation.employee_id)
    if not target or not target.is_active or not employee or not employee.is_active:
        raise ValueError("The target brand-process or recommended employee is no longer active.")

    employees, allocations, bps, rules, staffing, offs, leaves, comps, holidays = _load_context(db, day)
    source_allocation = next((
        a for a in allocations
        if a.employee_id == employee.id
        and a.brand_process_id == recommendation.source_brand_process_id
        and a.is_active
        and _in_effect(a.valid_from, a.valid_until, day)
    ), None)
    source_ok = bool(
        source_allocation
        and source_allocation.allocation_percent >= recommendation.allocation_percent
    )
    source_bp = db.get(BrandProcess, recommendation.source_brand_process_id)
    if not source_ok or not source_bp or source_bp.process_id != target.process_id:
        raise ValueError("The employee's same-process cross-training allocation or capacity is no longer valid.")
    if any(
        a.employee_id == employee.id and a.brand_process_id == target.id and a.is_active
        for a in allocations
    ):
        raise ValueError("The employee now has a permanent allocation to this target. Refresh recommendations.")
    if _unavailable(db, employee.id, day, offs, leaves, comps):
        raise ValueError("The recommended employee is now unavailable on this date.")

    rule = rules.get(target.id)
    if not _is_operating_day(day, rule, day in holidays):
        raise ValueError("The target brand-process is not operating on this date.")

    assignments = db.scalars(
        select(RosterAssignment).where(
            RosterAssignment.roster_id == roster_id,
            RosterAssignment.work_date == day,
        )
    ).all()
    current_load = sum(a.allocation_percent for a in assignments if a.employee_id == employee.id)
    if current_load + recommendation.allocation_percent > 100:
        raise ValueError("The employee no longer has enough daily capacity.")
    if any(a.brand_process_id == target.id and a.employee_id == employee.id for a in assignments):
        raise ValueError("This employee is already assigned to the target process on this date.")

    required = _staffing_for_day(staffing.get(target.id, []), day)
    current_coverage = sum(1 for a in assignments if a.brand_process_id == target.id)
    if current_coverage >= required:
        raise ValueError("This coverage gap has already been filled. Refresh recommendations.")

    assignment = RosterAssignment(
        roster_id=roster_id,
        work_date=day,
        brand_process_id=target.id,
        employee_id=employee.id,
        allocation_percent=recommendation.allocation_percent,
        source="BACKUP_APPROVED",
    )
    recommendation.status = "APPROVED"
    recommendation.decision_note = note
    recommendation.decided_at = datetime.now(timezone.utc)
    db.add(assignment)
    db.commit()
    db.refresh(recommendation)
    return recommendation


def reject_backup(db: Session, roster_id: int, recommendation_id: int, note: str | None = None):
    recommendation = db.scalar(
        select(BackupRecommendation).where(
            BackupRecommendation.id == recommendation_id,
            BackupRecommendation.roster_id == roster_id,
        )
    )
    if not recommendation:
        raise LookupError("Backup recommendation not found for this roster.")
    if recommendation.status != "PENDING":
        raise ValueError(f"Recommendation is {recommendation.status}; only PENDING recommendations can be rejected.")
    recommendation.status = "REJECTED"
    recommendation.decision_note = note
    recommendation.decided_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(recommendation)
    return recommendation
