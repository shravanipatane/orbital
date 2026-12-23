from datetime import date
from sqlalchemy import select
import app.models as m
from app.scheduler.engine import generate_monthly_roster

TUE = date(2027, 1, 5)


def on(db, day):
    return db.scalars(select(m.RosterAssignment).where(m.RosterAssignment.work_date == day)).all()


def test_preference_is_overridden_when_coverage_needs_it(db):
    db.add(m.EmployeeOffPreference(employee_id=1, day_of_week=2)); db.commit()
    generate_monthly_roster(db, 2027, 1)
    assert [a.source for a in on(db, TUE)] == ["PREF_OVERRIDE"]
    assert on(db, date(2027, 1, 4)) == []  # fixed Monday off is never overridden


def test_preference_is_respected_when_someone_else_can_cover(db):
    db.add(m.Employee(id=2, employee_code="T2", full_name="Zed Two")); db.flush()
    db.add_all([m.EmployeeAllocation(employee_id=2, brand_process_id=1, allocation_percent=100),
                m.EmployeeOffPreference(employee_id=1, day_of_week=2)]); db.commit()
    generate_monthly_roster(db, 2027, 1)
    assert [a.employee_id for a in on(db, TUE)] == [2]
