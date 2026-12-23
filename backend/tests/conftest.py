import os, sys, types, pathlib
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]))
os.environ['DATABASE_URL']='sqlite://'
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
import types
from app.db.base import Base
sys.modules['app.db.database']=types.SimpleNamespace(get_db=lambda: None,engine=None,SessionLocal=None)
import app.models as m
from app.models.employee import Employee
import pytest
from datetime import date

@pytest.fixture
def db():
    """One brand-process, weekdays only; employee 1 has Mondays off."""
    e = create_engine("sqlite://", poolclass=StaticPool)
    Base.metadata.create_all(e)
    s = Session(e, autoflush=False)
    s.add_all([Employee(id=1, employee_code="T1", full_name="Test One"),
               m.Brand(id=1, name="B", code="B"), m.Process(id=1, name="CS", code="CS")])
    s.flush()
    s.add(m.BrandProcess(id=1, brand_id=1, process_id=1)); s.flush()
    s.add_all([m.EmployeeAllocation(employee_id=1, brand_process_id=1, allocation_percent=100),
               m.OperatingRule(brand_process_id=1, calendar_type="WEEKDAYS_ONLY", weekly_off_days="6"),
               m.EmployeeWeeklyOff(employee_id=1, day_of_week=1)])
    s.commit()
    yield s
    s.close()
