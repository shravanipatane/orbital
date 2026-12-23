from datetime import date
import pytest
from fastapi import HTTPException
from sqlalchemy import select
import app.models as m
from app.api.routes.rosters import add_assignment
from app.schemas.roster import AssignmentCreate
from app.scheduler.engine import generate_monthly_roster, validate_roster, _is_operating_day


def test_missing_rule_is_never_validated(db):
    db.query(m.OperatingRule).delete(); db.commit()
    roster = generate_monthly_roster(db, 2027, 1)
    assert roster.status == "GENERATED_WITH_CONFLICTS"
    _, conflicts = validate_roster(db, roster.id)
    assert [c.conflict_type for c in conflicts] == ["MISSING_OPERATING_RULE"]


@pytest.mark.parametrize("day", [date(2027, 1, 2), date(2027, 1, 3), date(2027, 1, 4)])
def test_bad_manual_edit_is_rejected_and_not_saved(db, day):
    """Saturday closed, Sunday closed, Monday weekly off."""
    roster = generate_monthly_roster(db, 2027, 1)
    before = len(db.scalars(select(m.RosterAssignment)).all())
    with pytest.raises(HTTPException):
        add_assignment(roster.id, AssignmentCreate(work_date=day, brand_process_id=1, employee_id=1), db)
    assert len(db.scalars(select(m.RosterAssignment)).all()) == before


def test_validator_flags_assignment_on_closed_day(db):
    roster = generate_monthly_roster(db, 2027, 1)
    db.add(m.RosterAssignment(roster_id=roster.id, work_date=date(2027, 1, 2),
                              brand_process_id=1, employee_id=1, allocation_percent=100))
    db.commit()
    _, conflicts = validate_roster(db, roster.id)
    assert "NON_OPERATING_DAY" in {c.conflict_type for c in conflicts}


def test_all_days_respects_works_sundays():
    rule = m.OperatingRule(calendar_type="ALL_DAYS", works_sundays=False,
                           works_public_holidays=False, weekly_off_days="6")
    assert not _is_operating_day(date(2027, 1, 3), rule, False)
