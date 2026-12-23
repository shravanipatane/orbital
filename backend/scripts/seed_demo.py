"""Idempotently seed a small realistic ORBITAL demo dataset.

Run from backend/: python -m scripts.seed_demo
Existing employee and pod tables are reused. The script skips records already
present by unique code/name and is safe to run more than once.
"""
from sqlalchemy import select
from app.db.database import SessionLocal
from app.models import Employee, Pod, Brand, Process
from app.models.operations import (
    PodLead, BrandProcess, EmployeeAllocation, OperatingRule,
    StaffingRequirement, EmployeeWeeklyOff, PublicHoliday,
)

POD_NAMES = ["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta"]
BRANDS = [
    ("Aster & Co", "ASTER"), ("Nuvia", "NUVIA"), ("Morrow", "MORROW"),
    ("Kora Living", "KORA"), ("Daily Ritual", "DAILY"), ("Urban Nest", "URBAN"),
    ("PureForm", "PURE"), ("Little Loom", "LOOM"), ("Velora", "VELORA"),
    ("Northstar", "NORTH"),
]
PROCESSES = [
    ("Customer Support", "CS"), ("Abandoned Cart Conversions", "ACC"), ("Retention", "RET"),
    ("NDR", "NDR"), ("Order Management", "ORDER"), ("Social Care", "SOCIAL"),
]
NAMES = [
    "Aarav Mehta","Diya Shah","Ishaan Rao","Anaya Iyer","Kabir Nair",
    "Sara Khan","Vivaan Das","Myra Joshi","Arjun Pillai","Aadhya Roy",
    "Reyansh Kapoor","Kiara Menon","Aditya Kulkarni","Saanvi Patel","Rohan Gupta",
    "Ira Desai","Atharv Singh","Anvi Reddy","Dev Malhotra","Tara Bose",
    "Neil Fernandes","Mira Chawla","Yash Verma","Riya Sethi","Om Prakash",
    "Zoya Ali","Kian Thomas","Pihu Jain","Arnav Ghosh","Navya Bhat",
    "Dhruv Sinha","Meera Nambiar","Ayaan Dutta","Ishita Rao","Parth Shah",
]

def get_or_create(db, model, field, value, **kwargs):
    obj = db.scalar(select(model).where(getattr(model, field) == value))
    if obj is None:
        obj = model(**{field: value}, **kwargs)
        db.add(obj); db.flush()
    return obj

def main():
    db = SessionLocal()
    try:
        pods = [get_or_create(db, Pod, "name", name, description=f"{name} operations pod") for name in POD_NAMES]
        employees = []
        for i, name in enumerate(NAMES):
            pod = pods[i % len(pods)]
            code = f"ORB-{i+1:03d}"
            employee = db.scalar(select(Employee).where(Employee.employee_code == code))
            if employee is None:
                employee = Employee(employee_code=code, full_name=name,
                    email=f"demo{i+1:03d}@orbital.example",
                    designation="Pod Lead" if i % 6 == 0 else "Operations Associate",
                    pod_id=pod.id, is_active=True)
                db.add(employee); db.flush()
            employees.append(employee)

        for i, pod in enumerate(pods):
            lead = employees[i]
            if not db.scalar(select(PodLead).where(PodLead.pod_id == pod.id)):
                db.add(PodLead(pod_id=pod.id, employee_id=lead.id))

        processes = [get_or_create(db, Process, "code", code, name=name, description=f"{name} workflow") for name, code in PROCESSES]
        brands = [get_or_create(db, Brand, "code", code, name=name, description=f"Demo D2C brand", is_active=True) for name, code in BRANDS]

        # Each brand has CS; some have additional processes to create realistic mixed coverage.
        brand_processes = {}
        for bi, brand in enumerate(brands):
            process_ids = [0] if bi < 8 else [0, 1, 2]
            if bi in (8, 9): process_ids = [0, 1, 2, 3, 4]
            for pi in process_ids:
                bp = db.scalar(select(BrandProcess).where(
                    BrandProcess.brand_id == brand.id,
                    BrandProcess.process_id == processes[pi].id))
                if bp is None:
                    bp = BrandProcess(brand_id=brand.id, process_id=processes[pi].id, is_active=True)
                    db.add(bp); db.flush()
                brand_processes[(bi, pi)] = bp

        for (bi, pi), bp in brand_processes.items():
            # 80% of brands use one primary resource for CS; larger brands have shared coverage.
            assigned = [employees[bi]] if bi < 8 else [employees[bi], employees[(bi+10) % len(employees)], employees[(bi+20) % len(employees)]]
            if pi != 0:
                assigned = [employees[(bi+pi*3) % len(employees)]]
            for employee in assigned:
                exists = db.scalar(select(EmployeeAllocation).where(
                    EmployeeAllocation.employee_id == employee.id,
                    EmployeeAllocation.brand_process_id == bp.id))
                if not exists:
                    db.add(EmployeeAllocation(employee_id=employee.id, brand_process_id=bp.id,
                        allocation_percent=100 if len(assigned)==1 else 50, is_active=True))
            if not db.scalar(select(OperatingRule).where(OperatingRule.brand_process_id == bp.id)):
                db.add(OperatingRule(brand_process_id=bp.id,
                    calendar_type="ALL_DAYS" if bi in (8,9) else "WEEKDAYS_ONLY",
                    works_sundays=bi in (8,9), works_public_holidays=False,
                    weekly_off_days="6"))
            if not db.scalar(select(StaffingRequirement).where(
                StaffingRequirement.brand_process_id == bp.id,
                StaffingRequirement.day_of_week == 0)):
                db.add(StaffingRequirement(brand_process_id=bp.id, day_of_week=0, minimum_staff=1))

        for i, employee in enumerate(employees):
            weekday = (i % 5) + 1
            if not db.scalar(select(EmployeeWeeklyOff).where(
                EmployeeWeeklyOff.employee_id == employee.id,
                EmployeeWeeklyOff.day_of_week == weekday)):
                db.add(EmployeeWeeklyOff(employee_id=employee.id, day_of_week=weekday))

        holidays = [("2027-01-26", "Republic Day"), ("2027-03-22", "Demo Regional Holiday")]
        for d, name in holidays:
            from datetime import date
            holiday_date = date.fromisoformat(d)
            if not db.scalar(select(PublicHoliday).where(
                PublicHoliday.holiday_date == holiday_date,
                PublicHoliday.region == "DEFAULT")):
                db.add(PublicHoliday(holiday_date=holiday_date, name=name, region="DEFAULT"))

        db.commit()
        print(f"Seed complete: {len(employees)} employees, {len(pods)} pods, {len(brands)} brands, {len(processes)} processes.")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()

if __name__ == "__main__":
    main()
