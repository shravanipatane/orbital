# ORBITAL Phase 05 — Monthly Roster Engine

## Included
- Monthly roster generation using employee allocations, brand-process operating rules, staffing requirements, weekly offs, approved leave, public holidays and used comp-offs.
- Deterministic fairness ordering: lowest same-day allocated workload first, then lower allocation percentage, then employee name.
- Hard coverage gaps are persisted as critical conflicts; roster status is `GENERATED_WITH_CONFLICTS`, never falsely marked valid.
- Manual assignment add/remove endpoints followed by validation.
- Versioned roster generation for a month.

## Install
Extract this package into `C:\Projects\orbital\backend`, replacing matching files. Keep your local `.env`. Install dependencies using `pip install -r requirements-phase05.txt`.

## Run
`python -m uvicorn app.main:app --reload`

## Generate a roster
POST `/api/rosters/generate` with JSON:
```json
{"year":2027,"month":1,"replace_existing":false}
```

Then inspect:
- GET `/api/rosters`
- GET `/api/rosters/{roster_id}/assignments`
- GET `/api/rosters/{roster_id}/conflicts`
- POST `/api/rosters/{roster_id}/validate`

Manual changes:
- POST `/api/rosters/{roster_id}/assignments` with `work_date`, `brand_process_id`, `employee_id`.
- DELETE `/api/rosters/{roster_id}/assignments/{assignment_id}`

## Important scheduling semantics
- `day_of_week=0` is the fallback staffing requirement; an exact weekday row overrides it.
- Weekday numbering is ISO: Monday=1, Sunday=7.
- Approved leave is unavailable; pending leave is not treated as approved.
- A used comp-off blocks the `used_on` date. An available comp-off is an entitlement, not automatically a booked day off.
- Optional holidays do not close a process. Non-optional DEFAULT-region holidays are considered.
- Employee allocation percentages are treated as daily capacity; total assigned percentage per employee/date may not exceed 100.
- This is a deterministic baseline scheduler, not an optimizer. It reports unresolved gaps instead of inventing coverage.

## Limitations to address in next iteration
- Regional holiday mapping per brand/process is not yet modeled; this phase uses DEFAULT-region holidays.
- `CUSTOM` calendar currently treats non-configured weekly-off days as operating days.
- The independent validator checks employee availability, active allocations and workload capacity; full minimum-staffing reconciliation and process calendar revalidation will be expanded in Phase 06.
- `create_all()` creates new tables for local development; use Alembic migrations for production schema changes.
