# ORBITAL: Smart Roster Management

## Overview and problem
An operations team supporting many D2C brands must build a monthly roster that keeps every brand-process covered despite weekly offs, holidays, leave, comp-offs and shared staff. ORBITAL generates the roster, validates it, reports what cannot be satisfied and helps the manager fix it.

## Architecture and stack
React + TypeScript + Vite (frontend) → FastAPI + SQLAlchemy (backend) → PostgreSQL on Supabase. The frontend is hosted on Vercel; the backend is hosted separately.

## Database and relationships
- `pods` 1—n `employees`; `pod_leads` gives each pod one lead.
- `brands` n—n `processes` through `brand_processes`, the unit that is scheduled.
- `employee_allocations`: employee to brand-process, with percentage and validity dates.
- `operating_rules` (one per brand-process), `staffing_requirements` (every day or a weekday, with dates).
- `employee_weekly_offs`, `leave_requests`, `comp_offs`, `public_holidays`.
- `rosters` (versioned per month) → `roster_assignments`, `roster_conflicts`, `backup_recommendations`.
- `app_users`, `app_sessions`.

## Scheduler
For each day, open brand-processes are filled scarcest first (fewest spare eligible people). Candidates are ordered by current load, allocation size, days already worked, name and id, so the result is deterministic. This is a greedy heuristic, not an optimiser.

**Hard constraints:** operating calendar, minimum staff, allocation validity, active records, weekly off, approved leave, comp-off, 100% daily capacity.
**Soft preferences:** preferred day off (Manage data > off preferences) and workload balancing. A preference is overridden only when coverage needs it, and the assignment is marked `PREF_OVERRIDE`. A weekly off is always mandatory.

## Calendars
A process is closed on the days listed in "weekly off days" (1 = Monday). Sundays and public holidays need their own "works" flags. For 365-day cover: `ALL_DAYS`, works Sundays, works holidays, blank weekly off days.

## Conflict detection
A validator runs after generation, after roster edits and after data changes (latest version of current and future months). It reports coverage gaps, leave, weekly-off and comp-off clashes, invalid allocations, over-allocation, inactive employees, closed-day assignments and missing rules. Rejected assignments do not count as coverage. A roster with conflicts cannot be published.

## Backups
For each gap ORBITAL suggests available people who work the same process (same brand or another). Nothing changes until a Manager approves. Partial capacity (for example 50%) counts as one person, so check the percentage before approving.

## Authentication and roles
Email and password (Argon2), short-lived access token, HttpOnly refresh cookie, lockout after 5 failures. The server enforces roles. Viewer: read and export. Manager: also edit, generate, approve, publish. Admin: also manage users.

## Installation and environment (PowerShell)
    cd backend
    python -m venv .venv
    .\.venv\Scripts\python.exe -m pip install -r requirements.txt
    copy .env.example .env      # set DATABASE_URL, AUTH_SECRET (32+ characters), FRONTEND_ORIGIN
    .\.venv\Scripts\python.exe -m scripts.create_admin
    .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload

    cd ..\frontend
    npm ci
    copy .env.example .env      # set VITE_API_BASE_URL
    npm run dev

If the 3D packages are not found, also run `npm ci` in the project root.

## Demo data
`python -m scripts.seed_assessment` fills an **empty** database: 36 employees, 30 brands (80% single-resource) and one intentional coverage gap on 12–13 January 2027. It refuses to run on a database with data. `scripts.seed_demo` is the older, smaller seed; it produces many coverage gaps.

## Tests
    cd backend; .\.venv\Scripts\python.exe -m pytest tests
    cd frontend; npm run build

## Deployment
Backend: start `uvicorn app.main:app --host 0.0.0.0 --port $PORT` from `backend/` with the variables above; `FRONTEND_ORIGIN` must be the exact Vercel URL. Health check: `/api/health`. Frontend: set `VITE_API_BASE_URL` in Vercel and redeploy. Deploy both together.

## Demo access
Ask the Admin for a Viewer or Manager account. Do not commit passwords.

## API
All routes need a signed-in user except health and login/refresh/logout/reset. Writes need Manager or Admin. Interactive schemas are at `/docs` when running locally with a token.

| Methods | Path |
|---|---|
| GET | `/` |
| GET | `/api/health` |
| POST | `/api/auth/login` |
| POST | `/api/auth/refresh` |
| POST | `/api/auth/logout` |
| GET | `/api/auth/me` |
| POST | `/api/auth/reset` |
| GET, POST | `/api/users` |
| PATCH | `/api/users/{user_id}` |
| POST | `/api/users/{user_id}/reset-link` |
| POST, GET | `/api/employees/` |
| GET, PATCH, DELETE | `/api/employees/{employee_id}` |
| GET, POST | `/api/pods/` |
| GET | `/api/pods/{pod_id}` |
| POST, GET | `/api/brands` |
| POST, GET | `/api/processes` |
| GET, POST | `/api/pod-leads` |
| GET, POST | `/api/brand-processes` |
| POST, GET | `/api/allocations` |
| GET, POST | `/api/operating-rules` |
| GET, POST | `/api/staffing-requirements` |
| POST, GET | `/api/weekly-offs` |
| POST, GET | `/api/leaves` |
| PATCH | `/api/leaves/{leave_id}` |
| POST, GET | `/api/holidays` |
| POST, GET | `/api/comp-offs` |
| POST | `/api/comp-offs/{comp_off_id}/approve` |
| PATCH, DELETE | `/api/allocations/{allocation_id}` |
| POST | `/api/rosters/generate` |
| GET | `/api/rosters` |
| GET | `/api/rosters/{roster_id}` |
| GET, POST | `/api/rosters/{roster_id}/assignments` |
| GET | `/api/rosters/{roster_id}/conflicts` |
| DELETE | `/api/rosters/{roster_id}/assignments/{assignment_id}` |
| POST | `/api/rosters/{roster_id}/validate` |
| POST, GET | `/api/rosters/{roster_id}/backup-recommendations` |
| POST | `/api/rosters/{roster_id}/backup-recommendations/{recommendation_id}/approve` |
| POST | `/api/rosters/{roster_id}/backup-recommendations/{recommendation_id}/reject` |
| GET | `/api/rosters/{roster_id}/coverage` |
| POST | `/api/rosters/{roster_id}/publish` |
| GET | `/api/rosters/{roster_id}/export.csv` |
| PATCH, DELETE | `/api/admin/{kind}/{item_id}` |

## Assessment questions
1. **Modelling:** employees belong to pods with a lead. Brands and processes meet in brand-processes. Dated, percentage allocations link employees to them, so one person can serve several brands and several people can share one process.
2. **Generation and validation:** open processes are filled scarcest first from eligible people up to the minimum staffing. A separate validation pass then re-checks every assignment and every required slot and sets the status.
3. **Single and multi-resource brands:** same model. A single-resource brand has one person allocated, so any absence is a gap. In a multi-resource brand a colleague on the same process is scheduled or suggested.
4. **Sole employee unavailable:** a coverage gap is recorded and publishing is blocked. People working the same process elsewhere are suggested; the manager approves. If none exists, the gap stays open and needs a cross-trained allocation.
5. **Conflicts and insufficient staffing:** mandatory rules are never relaxed to fill a slot. The gap shows date, brand, process, required and actual staff.
6. **Automation and control:** generation, validation and suggestions are automatic. Allocations, leave, comp-offs, backups, edits and publishing are human decisions because they need client context.
7. **Doubling size:** batch queries, add pagination and indexes, generate in a background job, add database migrations, and replace the greedy pass with a constraint solver (OR-Tools CP-SAT).
8. **One more week:** fair weekly-off distribution, explanations with concrete fixes per conflict, carrying manual edits into new versions, and pod-lead approval.

## Known limitations
- Greedy scheduling can miss a solution that a solver would find.
- One minimum-staff value per weekday; no shifts or hours.
- New roster versions do not copy manual edits or approved backups.
- A stale assignment (person later on leave) stays flagged until a manager removes it.
- No notifications by email, no migration tool.
- The refresh cookie is cross-site; browsers that block third-party cookies will sign users out on reload.
- "AI Intelligence" is rule-based; no AI model is connected.
