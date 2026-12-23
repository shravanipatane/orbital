"""Deterministic monthly roster generator. Hard constraints are never silently waived."""
from calendar import monthrange
from datetime import date, datetime, timezone
from sqlalchemy import select, delete
from app.models import Employee, Brand, Process
from app.models.operations import (
    BrandProcess, EmployeeAllocation, OperatingRule, StaffingRequirement,
    EmployeeWeeklyOff, LeaveRequest, PublicHoliday, CompOff, EmployeeOffPreference,
)
from app.models.roster import Roster, RosterAssignment, RosterConflict
from app.models.backup import BackupRecommendation


def _in_effect(start, end, day):
    return (start is None or start <= day) and (end is None or end >= day)


def _parse_days(value):
    try:
        return {int(x.strip()) for x in (value or "").split(",") if x.strip()}
    except ValueError:
        return set()


def _is_operating_day(day, rule, holiday):
    if not rule or not _in_effect(rule.effective_from, rule.effective_until, day):
        return False
    weekday = day.isoweekday()
    off_days = _parse_days(rule.weekly_off_days)
    if weekday in off_days:
        return False
    if weekday == 7 and not rule.works_sundays:
        return False
    if holiday and not rule.works_public_holidays:
        return False
    if rule.calendar_type == "WEEKDAYS_ONLY":
        if weekday == 7 and not rule.works_sundays:
            return False
        if weekday == 6:
            return False
        return True
    if rule.calendar_type == "EXCEPT_HOLIDAYS":
        return not holiday
    if rule.calendar_type in ("ALL_DAYS", "CUSTOM"):
        return True
    return False


def _staffing_for_day(rows, day):
    matching = [r for r in rows if _in_effect(r.effective_from, r.effective_until, day)]
    exact = [r for r in matching if r.day_of_week == day.isoweekday()]
    generic = [r for r in matching if r.day_of_week == 0]
    chosen = exact[-1] if exact else (generic[-1] if generic else None)
    return chosen.minimum_staff if chosen else 1


def _active_brand_processes(db):
    """Active brand-processes whose brand and process are also active."""
    return db.scalars(
        select(BrandProcess)
        .join(Brand, Brand.id == BrandProcess.brand_id)
        .join(Process, Process.id == BrandProcess.process_id)
        .where(BrandProcess.is_active.is_(True), Brand.is_active.is_(True), Process.is_active.is_(True))
        .order_by(BrandProcess.id)
    ).all()


def _missing_rule_conflicts(roster_id, year, month, bp_rows, rules, labels):
    """An active brand-process with no rule must block validation, not vanish."""
    return [RosterConflict(
        roster_id=roster_id, work_date=date(year, month, 1), brand_process_id=bp.id,
        conflict_type="MISSING_OPERATING_RULE", severity="CRITICAL",
        message=f"{labels[bp.id]} has no operating rule, so its coverage cannot be checked.",
    ) for bp in bp_rows if bp.id not in rules]


def _unavailable(db, employee_id, day, weekly_offs, leaves, compoffs):
    if any(w.day_of_week == day.isoweekday() and _in_effect(w.effective_from, w.effective_until, day)
           for w in weekly_offs.get(employee_id, [])):
        return "WEEKLY_OFF"
    if any(l.status == "APPROVED" and l.start_date <= day <= l.end_date for l in leaves.get(employee_id, [])):
        return "APPROVED_LEAVE"
    if any(c.status == "USED" and c.used_on == day for c in compoffs.get(employee_id, [])):
        return "COMP_OFF"
    return None


def generate_monthly_roster(db, year: int, month: int, replace_existing: bool = False):
    last_day = monthrange(year, month)[1]
    existing = db.scalar(
        select(Roster).where(Roster.year == year, Roster.month == month).order_by(Roster.version.desc())
    )
    if existing and not replace_existing:
        raise ValueError(f"A roster already exists for {year}-{month:02d}. Set replace_existing=true to create a new version.")
    version = (existing.version + 1) if existing else 1
    roster = Roster(year=year, month=month, version=version, status="GENERATING")
    db.add(roster)
    db.flush()

    employees = db.scalars(select(Employee).where(Employee.is_active.is_(True))).all()
    employee_by_id = {e.id: e for e in employees}
    allocations = db.scalars(select(EmployeeAllocation).where(EmployeeAllocation.is_active.is_(True))).all()
    bp_rows = _active_brand_processes(db)
    rules = {r.brand_process_id: r for r in db.scalars(select(OperatingRule)).all()}
    staffing_rows = db.scalars(select(StaffingRequirement)).all()
    weekly_off_rows = db.scalars(select(EmployeeWeeklyOff)).all()
    leave_rows = db.scalars(select(LeaveRequest).where(LeaveRequest.status == "APPROVED")).all()
    holiday_rows = db.scalars(select(PublicHoliday).where(PublicHoliday.is_optional.is_(False))).all()
    compoff_rows = db.scalars(select(CompOff)).all()

    bp_ids = {bp.id for bp in bp_rows}
    bp_allocations = {}
    for allocation in allocations:
        if allocation.brand_process_id in bp_ids:
            bp_allocations.setdefault(allocation.brand_process_id, []).append(allocation)

    staffing_by_bp, offs_by_emp, leaves_by_emp, comp_by_emp = {}, {}, {}, {}
    for row in staffing_rows:
        staffing_by_bp.setdefault(row.brand_process_id, []).append(row)
    for row in weekly_off_rows:
        offs_by_emp.setdefault(row.employee_id, []).append(row)
    for row in leave_rows:
        leaves_by_emp.setdefault(row.employee_id, []).append(row)
    for row in compoff_rows:
        comp_by_emp.setdefault(row.employee_id, []).append(row)

    holiday_dates = {h.holiday_date for h in holiday_rows}
    prefs_by_emp = {}
    for row in db.scalars(select(EmployeeOffPreference)).all():
        prefs_by_emp.setdefault(row.employee_id, []).append(row)
    brand_names = {b.id: b.name for b in db.scalars(select(Brand)).all()}
    process_names = {p.id: p.name for p in db.scalars(select(Process)).all()}
    bp_label = {
        bp.id: f"{brand_names.get(bp.brand_id, 'Brand')} / {process_names.get(bp.process_id, 'Process')}"
        for bp in bp_rows
    }

    conflicts, assignments = [], []
    worked = {}
    for day_num in range(1, last_day + 1):
        day = date(year, month, day_num)
        holiday = day in holiday_dates
        day_load = {}
        # Preserve current deterministic assignment ordering; the validator remains independent.
        def prefers_off(employee_id):
            return any(p.day_of_week == day.isoweekday() and _in_effect(p.effective_from, p.effective_until, day)
                       for p in prefs_by_emp.get(employee_id, []))

        def eligible(bp):
            found = []
            for allocation in bp_allocations.get(bp.id, []):
                employee = employee_by_id.get(allocation.employee_id)
                if not employee or not _in_effect(allocation.valid_from, allocation.valid_until, day):
                    continue
                if _unavailable(db, employee.id, day, offs_by_emp, leaves_by_emp, comp_by_emp):
                    continue
                if day_load.get(employee.id, 0) + allocation.allocation_percent > 100:
                    continue
                found.append((
                    day_load.get(employee.id, 0), allocation.allocation_percent,
                    employee.full_name.casefold(), employee, allocation,
                ))
            return found

        # Fill the scarcest processes first, so a shared employee is not used up
        # on a process that has other people available.
        todays = [bp for bp in bp_rows if _is_operating_day(day, rules.get(bp.id), holiday)]
        todays.sort(key=lambda bp: (len(eligible(bp)) - _staffing_for_day(staffing_by_bp.get(bp.id, []), day), bp.id))
        for bp in todays:
            required = _staffing_for_day(staffing_by_bp.get(bp.id, []), day)
            candidates = eligible(bp)
            candidates.sort(key=lambda x: (prefers_off(x[3].id), x[0], x[1], worked.get(x[3].id, 0), x[2], x[3].id))
            chosen = candidates[:required]
            for _, _, _, employee, allocation in chosen:
                worked[employee.id] = worked.get(employee.id, 0) + 1
                day_load[employee.id] = day_load.get(employee.id, 0) + allocation.allocation_percent
                assignments.append(RosterAssignment(
                    roster_id=roster.id, work_date=day, brand_process_id=bp.id,
                    employee_id=employee.id, allocation_percent=allocation.allocation_percent, source="PREF_OVERRIDE" if prefers_off(employee.id) else "AUTO",
                ))
            if len(chosen) < required:
                conflicts.append(RosterConflict(
                    roster_id=roster.id, work_date=day, brand_process_id=bp.id,
                    conflict_type="COVERAGE_GAP", severity="CRITICAL",
                    message=f"{bp_label[bp.id]} requires {required} staff but only {len(chosen)} eligible employee(s) could be assigned.",
                ))
    conflicts += _missing_rule_conflicts(roster.id, year, month, bp_rows, rules, bp_label)
    db.add_all(assignments)
    db.add_all(conflicts)
    db.flush()
    roster.status = "GENERATED_WITH_CONFLICTS" if conflicts else "VALIDATED"
    roster.generated_at = datetime.now(timezone.utc)
    db.commit()
    # The validator has the final word on the status of a generated roster.
    roster, _ = validate_roster(db, roster.id)
    return roster


def validate_roster(db, roster_id: int):
    roster = db.get(Roster, roster_id)
    if not roster:
        raise ValueError("Roster not found.")
    db.execute(delete(RosterConflict).where(RosterConflict.roster_id == roster_id))
    assignments = db.scalars(select(RosterAssignment).where(RosterAssignment.roster_id == roster_id)).all()

    active_employees = {
        e.id: e for e in db.scalars(select(Employee).where(Employee.is_active.is_(True))).all()
    }
    allocs = db.scalars(select(EmployeeAllocation).where(EmployeeAllocation.is_active.is_(True))).all()
    alloc_lookup = {(a.employee_id, a.brand_process_id): a for a in allocs}
    approved_backups = db.scalars(
        select(BackupRecommendation).where(
            BackupRecommendation.roster_id == roster_id,
            BackupRecommendation.status == "APPROVED",
        )
    ).all()
    backup_lookup = {
        (r.work_date, r.brand_process_id, r.employee_id): r for r in approved_backups
    }

    offs = db.scalars(select(EmployeeWeeklyOff)).all()
    leaves = db.scalars(select(LeaveRequest).where(LeaveRequest.status == "APPROVED")).all()
    comps = db.scalars(select(CompOff)).all()
    bp_rows = _active_brand_processes(db)
    rules = {r.brand_process_id: r for r in db.scalars(select(OperatingRule)).all()}
    staffing_rows = db.scalars(select(StaffingRequirement)).all()
    holidays = {
        h.holiday_date for h in db.scalars(select(PublicHoliday).where(PublicHoliday.is_optional.is_(False))).all()
    }
    brands = {b.id: b.name for b in db.scalars(select(Brand)).all()}
    processes = {p.id: p.name for p in db.scalars(select(Process)).all()}
    bp_labels = {
        bp.id: f"{brands.get(bp.brand_id, 'Brand')} / {processes.get(bp.process_id, 'Process')}"
        for bp in bp_rows
    }

    offs_by, leaves_by, comps_by = {}, {}, {}
    for row in offs:
        offs_by.setdefault(row.employee_id, []).append(row)
    for row in leaves:
        leaves_by.setdefault(row.employee_id, []).append(row)
    for row in comps:
        comps_by.setdefault(row.employee_id, []).append(row)

    conflicts, seen, daily_load, coverage = [], {}, {}, {}
    for assignment in assignments:
        found_before = len(conflicts)
        key = (assignment.work_date, assignment.employee_id)
        employee = active_employees.get(assignment.employee_id)
        allocation = alloc_lookup.get((assignment.employee_id, assignment.brand_process_id))
        approved_backup = backup_lookup.get(
            (assignment.work_date, assignment.brand_process_id, assignment.employee_id)
        )

        if not employee:
            conflicts.append(RosterConflict(
                roster_id=roster_id, work_date=assignment.work_date,
                brand_process_id=assignment.brand_process_id, employee_id=assignment.employee_id,
                conflict_type="INACTIVE_EMPLOYEE", severity="CRITICAL",
                message="Assignment references an inactive or missing employee.",
            ))

        valid_permanent = bool(
            allocation and _in_effect(allocation.valid_from, allocation.valid_until, assignment.work_date)
        )
        valid_backup = bool(
            approved_backup and assignment.source == "BACKUP_APPROVED"
            and approved_backup.allocation_percent == assignment.allocation_percent
        )
        if not valid_permanent and not valid_backup:
            conflicts.append(RosterConflict(
                roster_id=roster_id, work_date=assignment.work_date,
                brand_process_id=assignment.brand_process_id, employee_id=assignment.employee_id,
                conflict_type="INVALID_ALLOCATION", severity="CRITICAL",
                message="Employee has neither a valid permanent allocation nor an approved date-specific backup assignment.",
            ))

        reason = _unavailable(db, assignment.employee_id, assignment.work_date, offs_by, leaves_by, comps_by)
        if reason:
            conflicts.append(RosterConflict(
                roster_id=roster_id, work_date=assignment.work_date,
                brand_process_id=assignment.brand_process_id, employee_id=assignment.employee_id,
                conflict_type=reason, severity="CRITICAL",
                message=f"Assignment conflicts with employee availability: {reason}.",
            ))

        if not _is_operating_day(assignment.work_date, rules.get(assignment.brand_process_id),
                                 assignment.work_date in holidays) or assignment.brand_process_id not in bp_labels:
            conflicts.append(RosterConflict(
                roster_id=roster_id, work_date=assignment.work_date,
                brand_process_id=assignment.brand_process_id, employee_id=assignment.employee_id,
                conflict_type="NON_OPERATING_DAY", severity="CRITICAL",
                message="Assignment is on a day when this brand-process is not operating.",
            ))

        load_percent = allocation.allocation_percent if valid_permanent else assignment.allocation_percent
        daily_load[key] = daily_load.get(key, 0) + load_percent
        seen.setdefault(key, []).append(assignment)
        if len(conflicts) == found_before:
            coverage[(assignment.work_date, assignment.brand_process_id)] = (
                coverage.get((assignment.work_date, assignment.brand_process_id), 0) + 1
            )

    for (day, employee_id), rows in seen.items():
        if daily_load.get((day, employee_id), 0) > 100:
            conflicts.append(RosterConflict(
                roster_id=roster_id, work_date=day, employee_id=employee_id,
                conflict_type="OVER_ALLOCATION", severity="CRITICAL",
                message=f"Employee {employee_id} is allocated {daily_load[(day, employee_id)]}% across assignments on this date (maximum 100%).",
            ))

    for day_num in range(1, monthrange(roster.year, roster.month)[1] + 1):
        day = date(roster.year, roster.month, day_num)
        for bp in bp_rows:
            if not _is_operating_day(day, rules.get(bp.id), day in holidays):
                continue
            required = _staffing_for_day(
                [r for r in staffing_rows if r.brand_process_id == bp.id], day
            )
            actual = coverage.get((day, bp.id), 0)
            if actual < required:
                conflicts.append(RosterConflict(
                    roster_id=roster_id, work_date=day, brand_process_id=bp.id,
                    conflict_type="COVERAGE_GAP", severity="CRITICAL",
                    message=f"{bp_labels.get(bp.id, 'Brand / Process')} requires {required} staff but roster has {actual}.",
                ))

    conflicts += _missing_rule_conflicts(roster_id, roster.year, roster.month, bp_rows, rules, bp_labels)
    db.add_all(conflicts)
    if conflicts:
        roster.status = "GENERATED_WITH_CONFLICTS"
    elif roster.status != "PUBLISHED":
        roster.status = "VALIDATED"
    db.commit()
    db.refresh(roster)
    return roster, conflicts


def revalidate_upcoming(db, today: date | None = None):
    """Recheck the latest version of the current and future months after data changes.

    Past months and superseded versions are history and are left untouched.
    """
    today = today or date.today()
    latest = {}
    for roster in db.scalars(select(Roster).order_by(Roster.version)).all():
        if (roster.year, roster.month) >= (today.year, today.month):
            latest[(roster.year, roster.month)] = roster.id
    for roster_id in latest.values():
        validate_roster(db, roster_id)


def coverage_report(db, roster_id: int):
    """Required versus validly assigned staff for every operating day."""
    roster = db.get(Roster, roster_id)
    if not roster:
        raise ValueError("Roster not found.")
    active = {e.id for e in db.scalars(select(Employee).where(Employee.is_active.is_(True))).all()}
    offs, leaves, comps, staffing = {}, {}, {}, {}
    for row in db.scalars(select(EmployeeWeeklyOff)).all():
        offs.setdefault(row.employee_id, []).append(row)
    for row in db.scalars(select(LeaveRequest).where(LeaveRequest.status == "APPROVED")).all():
        leaves.setdefault(row.employee_id, []).append(row)
    for row in db.scalars(select(CompOff)).all():
        comps.setdefault(row.employee_id, []).append(row)
    for row in db.scalars(select(StaffingRequirement)).all():
        staffing.setdefault(row.brand_process_id, []).append(row)
    rules = {r.brand_process_id: r for r in db.scalars(select(OperatingRule)).all()}
    holidays = {h.holiday_date for h in db.scalars(
        select(PublicHoliday).where(PublicHoliday.is_optional.is_(False))).all()}
    # Assignments the validator rejected do not count as coverage.
    rejected = {(c.work_date, c.brand_process_id, c.employee_id) for c in db.scalars(
        select(RosterConflict).where(RosterConflict.roster_id == roster_id)).all() if c.employee_id}
    assigned = {}
    for a in db.scalars(select(RosterAssignment).where(RosterAssignment.roster_id == roster_id)).all():
        if a.employee_id in active and (a.work_date, a.brand_process_id, a.employee_id) not in rejected \
                and not _unavailable(db, a.employee_id, a.work_date, offs, leaves, comps):
            assigned.setdefault((a.work_date, a.brand_process_id), []).append(a.employee_id)
    slots = []
    for number in range(1, monthrange(roster.year, roster.month)[1] + 1):
        day = date(roster.year, roster.month, number)
        for bp in _active_brand_processes(db):
            if _is_operating_day(day, rules.get(bp.id), day in holidays):
                slots.append({
                    "work_date": day.isoformat(), "brand_process_id": bp.id,
                    "required": _staffing_for_day(staffing.get(bp.id, []), day),
                    "employee_ids": assigned.get((day, bp.id), []),
                })
    required = sum(s["required"] for s in slots)
    filled = sum(min(s["required"], len(s["employee_ids"])) for s in slots)
    return {"required": required, "filled": filled,
            "percent": round(100 * filled / required, 1) if required else None, "slots": slots}
