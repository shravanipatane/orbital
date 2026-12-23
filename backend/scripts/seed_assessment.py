"""Assessment demo data for an EMPTY database only.

    cd backend
    set DATABASE_URL to a new, empty database, then:  python -m scripts.seed_assessment

It refuses to run if any brand or employee exists, so it cannot touch real records.
36 employees, 30 brands: 24 (80%) single-resource, 6 with three people each.
The one intended gap: a single-resource owner has approved leave in January 2027.
"""
from datetime import date
from sqlalchemy import select
from app.db.base import Base
from app.db.database import SessionLocal, engine
from app import models as m


def add(db, row):
    db.add(row); db.flush()
    return row


def seed(db):
    if db.scalar(select(m.Brand.id).limit(1)) or db.scalar(select(m.Employee.id).limit(1)):
        raise SystemExit("Database is not empty. Nothing changed.")
    pods = [add(db, m.Pod(name=n)) for n in ["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta"]]
    people = [add(db, m.Employee(employee_code=f"DEMO-{i:03d}", full_name=f"Demo Person {i:02d}",
                                 pod_id=pods[(i - 1) % 6].id)) for i in range(1, 37)]
    for i, pod in enumerate(pods):
        add(db, m.PodLead(pod_id=pod.id, employee_id=people[i].id))
    cs, acc, ndr = (add(db, m.Process(name=n, code=c)) for n, c in
                    [("Customer Support", "CS"), ("Abandoned Cart Conversions", "ACC"), ("NDR", "NDR")])

    def brand(number):
        return add(db, m.Brand(name=f"Demo Brand {number:02d}", code=f"DB{number:02d}"))

    def work(b, process, **rule):
        bp = add(db, m.BrandProcess(brand_id=b.id, process_id=process.id))
        add(db, m.OperatingRule(brand_process_id=bp.id, **rule))
        add(db, m.StaffingRequirement(brand_process_id=bp.id, day_of_week=0, minimum_staff=1))
        return bp

    def assign(person, bp, percent):
        add(db, m.EmployeeAllocation(employee_id=person.id, brand_process_id=bp.id, allocation_percent=percent))

    def offs(person, *days):
        for d in days:
            add(db, m.EmployeeWeeklyOff(employee_id=person.id, day_of_week=d))

    weekdays = dict(calendar_type="WEEKDAYS_ONLY", weekly_off_days="")
    mon_sat = dict(calendar_type="EXCEPT_HOLIDAYS", weekly_off_days="")
    all_days = dict(calendar_type="ALL_DAYS", works_sundays=True, works_public_holidays=True, weekly_off_days="")

    # 24 single-resource brands held by 18 people; the last 6 people hold two each.
    owners = people[:18]
    for i, owner in enumerate(owners):
        offs(owner, *((7,) if i % 3 == 0 else (6, 7)))
    for n in range(24):
        owner = owners[n] if n < 18 else owners[n - 6]
        index = owners.index(owner)
        percent = 50 if index >= 12 else 100
        assign(owner, work(brand(n + 1), cs, **(mon_sat if index % 3 == 0 else weekdays)), percent)

    # Six brands with three people: separate processes, plus two sharing support.
    for k in range(6):
        a, b, c = people[18 + 3 * k:21 + 3 * k]
        item = brand(25 + k)
        support = work(item, cs, **all_days)
        carts = work(item, acc, **mon_sat)
        returns = work(item, ndr, **weekdays)
        assign(a, support, 100); assign(b, support, 50); assign(b, carts, 50); assign(c, returns, 100)
        offs(a, 1); offs(b, 7); offs(c, 6, 7)
        if k == 0:
            add(db, m.StaffingRequirement(brand_process_id=support.id, day_of_week=3, minimum_staff=2))

    add(db, m.PublicHoliday(holiday_date=date(2027, 1, 26), name="Republic Day"))
    add(db, m.LeaveRequest(employee_id=people[1].id, start_date=date(2027, 1, 12),
                           end_date=date(2027, 1, 13), status="APPROVED", reason="Demo: sole resource away"))
    add(db, m.CompOff(employee_id=people[18].id, earned_on=date(2027, 1, 3),
                      used_on=date(2027, 1, 7), status="USED", notes="Demo: colleague covers"))
    db.commit()


if __name__ == "__main__":
    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        seed(db)
    print("Assessment demo data created.")
