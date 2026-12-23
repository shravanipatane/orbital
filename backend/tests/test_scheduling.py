from datetime import date
import pytest
from fastapi import HTTPException
from sqlalchemy import select
import app.models as m
from app.api.routes.operations import approve_comp_off
from app.api.routes.rosters import add_assignment, publish, export_csv
from app.schemas.operations import CompOffApprove, OperatingRuleCreate
from app.schemas.roster import AssignmentCreate
from app.scheduler.engine import (generate_monthly_roster, validate_roster, coverage_report,
                                  revalidate_upcoming, _is_operating_day)
from app.services.backup_service import recommend_backups, approve_backup

TUE, WED = date(2027, 1, 5), date(2027, 1, 6)


def person(db, i, bp=None, percent=100):
    db.add(m.Employee(id=i, employee_code=f"T{i}", full_name=f"Person {i}")); db.flush()
    if bp:
        db.add(m.EmployeeAllocation(employee_id=i, brand_process_id=bp, allocation_percent=percent))
    db.commit()


def second_brand(db, **rule):
    db.add(m.Brand(id=2, name="Other", code="O")); db.flush()
    db.add(m.BrandProcess(id=2, brand_id=2, process_id=1)); db.flush()
    db.add(m.OperatingRule(brand_process_id=2, **{"calendar_type": "WEEKDAYS_ONLY", "weekly_off_days": "6", **rule}))
    db.commit()


def on_leave(db, employee_id, day):
    db.add(m.LeaveRequest(employee_id=employee_id, start_date=day, end_date=day, status="APPROVED")); db.commit()


def staff(db, roster, day, bp=1):
    return sorted(a.employee_id for a in db.scalars(select(m.RosterAssignment).where(
        m.RosterAssignment.roster_id == roster.id, m.RosterAssignment.work_date == day,
        m.RosterAssignment.brand_process_id == bp)))


def kinds(db, roster, day):
    _, conflicts = validate_roster(db, roster.id)
    return sorted(c.conflict_type for c in conflicts if c.work_date == day)


def test_sole_resource_on_leave_is_a_gap(db):
    on_leave(db, 1, TUE)
    r = generate_monthly_roster(db, 2027, 1)
    assert staff(db, r, TUE) == [] and kinds(db, r, TUE) == ["COVERAGE_GAP"]


def test_colleague_covers_multi_resource_brand(db):
    person(db, 2, bp=1)
    on_leave(db, 1, TUE)
    r = generate_monthly_roster(db, 2027, 1)
    assert staff(db, r, TUE) == [2] and kinds(db, r, TUE) == []


def test_leave_after_generation_flags_gap_then_backup_resolves(db):
    r = generate_monthly_roster(db, 2027, 1)
    person(db, 2, bp=1)          # colleague added after generation
    on_leave(db, 1, TUE)
    assert kinds(db, r, TUE) == ["APPROVED_LEAVE", "COVERAGE_GAP"]
    rec = next(x for x in recommend_backups(db, r.id) if x.work_date == TUE)
    approve_backup(db, r.id, rec.id)
    assert kinds(db, r, TUE) == ["APPROVED_LEAVE"]   # covered; stale assignment still shown
    assert next(s for s in coverage_report(db, r.id)["slots"] if s["work_date"] == str(TUE))["employee_ids"] == [2]


def test_shared_employee_goes_to_the_process_nobody_else_can_cover(db):
    second_brand(db)
    person(db, 2, bp=1)
    db.add(m.EmployeeAllocation(employee_id=2, brand_process_id=2, allocation_percent=100)); db.commit()
    db.query(m.EmployeeAllocation).filter_by(employee_id=1).delete()
    db.add(m.EmployeeAllocation(employee_id=1, brand_process_id=1, allocation_percent=100)); db.commit()
    r = generate_monthly_roster(db, 2027, 1)
    assert staff(db, r, TUE, 1) == [1] and staff(db, r, TUE, 2) == [2]


def test_capacity_is_shared_across_brands(db):
    second_brand(db)
    db.add(m.EmployeeAllocation(employee_id=1, brand_process_id=2, allocation_percent=100)); db.commit()
    r = generate_monthly_roster(db, 2027, 1)
    assert len(staff(db, r, TUE, 1) + staff(db, r, TUE, 2)) == 1
    with pytest.raises(HTTPException):
        add_assignment(r.id, AssignmentCreate(work_date=TUE, brand_process_id=2, employee_id=1), db)


def test_approving_a_comp_off_invalidates_the_assignment(db):
    db.add(m.CompOff(id=1, employee_id=1, earned_on=date(2027, 1, 1))); db.commit()
    r = generate_monthly_roster(db, 2027, 1)
    approve_comp_off(1, CompOffApprove(used_on=TUE), db)
    revalidate_upcoming(db, date(2026, 12, 1))
    assert r.status == "GENERATED_WITH_CONFLICTS" and "COMP_OFF" in kinds(db, r, TUE)


def test_public_holiday_and_365_day_calendar(db):
    db.add(m.PublicHoliday(holiday_date=TUE, name="H")); db.commit()
    second_brand(db, calendar_type="ALL_DAYS", works_sundays=True, works_public_holidays=True, weekly_off_days="")
    slots = coverage_report(db, generate_monthly_roster(db, 2027, 1).id)["slots"]
    assert sum(s["brand_process_id"] == 2 for s in slots) == 31
    assert not any(s["brand_process_id"] == 1 and s["work_date"] == "2027-01-05" for s in slots)


def test_day_specific_minimum_overrides_generic(db):
    db.add_all([m.StaffingRequirement(brand_process_id=1, day_of_week=0, minimum_staff=1),
                m.StaffingRequirement(brand_process_id=1, day_of_week=3, minimum_staff=2)]); db.commit()
    r = generate_monthly_roster(db, 2027, 1)
    assert kinds(db, r, TUE) == [] and kinds(db, r, WED) == ["COVERAGE_GAP"]


def test_publish_blocked_until_clean(db):
    on_leave(db, 1, TUE)
    r = generate_monthly_roster(db, 2027, 1)
    with pytest.raises(HTTPException) as err:
        publish(r.id, db)
    assert err.value.status_code == 409 and r.status != "PUBLISHED"


def test_csv_uses_names(db):
    r = generate_monthly_roster(db, 2027, 1)
    assert "T1,Test One,B,CS,100,AUTO" in export_csv(r.id, db).body.decode()


def test_new_rule_is_open_saturday_and_bad_days_rejected():
    rule = OperatingRuleCreate(brand_process_id=1, calendar_type="ALL_DAYS", works_sundays=True)
    assert _is_operating_day(date(2027, 1, 2), m.OperatingRule(**rule.model_dump()), False)
    with pytest.raises(ValueError):
        OperatingRuleCreate(brand_process_id=1, weekly_off_days="sat")


def test_assessment_seed_has_only_the_intended_gap():
    from sqlalchemy import create_engine
    from sqlalchemy.orm import Session
    from sqlalchemy.pool import StaticPool
    from app.db.base import Base
    import sys, types
    sys.modules["app.db.database"].engine = None
    from scripts.seed_assessment import seed
    engine = create_engine("sqlite://", poolclass=StaticPool)
    Base.metadata.create_all(engine)
    with Session(engine, autoflush=False) as s:
        seed(s)
        r = generate_monthly_roster(s, 2027, 1)
        _, conflicts = validate_roster(s, r.id)
        assert sorted((c.conflict_type, c.work_date.day) for c in conflicts) == [("COVERAGE_GAP", 12), ("COVERAGE_GAP", 13)]
