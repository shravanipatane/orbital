# ORBITAL Phase 04 — Workforce configuration backend

## Included
- Brands and processes
- Brand/process combinations
- Employee allocations to brand/process combinations
- Pod lead assignments
- Operating calendar rules and minimum staffing requirements
- Employee weekly offs
- Leave requests with approval/rejection status
- Public holidays and comp-off balances
- REST endpoints and an idempotent demo seed script

## Install / run
Run from the `backend` directory with the project's virtual environment activated:

```powershell
pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```

Open `http://127.0.0.1:8000/docs`.

## Seed demo data
In another terminal, from `backend`:

```powershell
python -m scripts.seed_demo
```

The seed script creates 35 employees, 6 pods, 10 brands and 6 processes, plus allocations and baseline rules. It skips records that already exist by unique key.

## API groups
- Existing: `/api/employees`, `/api/pods`
- New: `/api/brands`, `/api/processes`, `/api/pod-leads`
- New: `/api/brand-processes`, `/api/allocations`
- New: `/api/operating-rules`, `/api/staffing-requirements`
- New: `/api/weekly-offs`, `/api/leaves`, `/api/holidays`, `/api/comp-offs`

## Important modelling conventions
- ISO weekdays: Monday=1 through Sunday=7 for employee weekly offs.
- Staffing requirement `day_of_week=0` means every day; 1=Monday through 7=Sunday.
- `calendar_type`: `ALL_DAYS`, `EXCEPT_HOLIDAYS`, `WEEKDAYS_ONLY`, or `CUSTOM`.
- Leave requests default to `PENDING`; only `APPROVED` leave should block a roster.
- Operating rules describe brand/process operation. Employee weekly offs describe individual availability. These are deliberately separate.

## Schema note
`Base.metadata.create_all()` creates new tables but does not alter existing tables. This phase avoids changing the existing `employees` and `pods` table definitions. For future schema changes, introduce Alembic migrations rather than relying on `create_all()` in production.

## Before running
- Keep the real database URL only in local `.env`.
- `.env.example` must contain placeholders only.
- Never commit `.env` or paste database credentials into chat.
- The demo seed data uses fictional people and `orbital.example` email addresses.
