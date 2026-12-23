# ORBITAL — Smart Workforce and Roster Management System

A browser-based tool that helps an operations manager plan, generate, validate and adjust monthly rosters for a team that supports many D2C brands. Built for the DataStraw AI/Tech Internship Assessment.

## Submission links

| | |
|---|---|
| **Live application** | https://orbital-bice-eight.vercel.app/ |
| **Source code** | https://github.com/shravanipatane/orbital |
| **LinkedIn** | [Shravani Patane](https://www.linkedin.com/in/shravani-patane/) |

The application is publicly deployed, so no development setup is needed to try it.

**Demo access:** sign-in is required and no credentials are published in this repository. Use the login supplied with the assessment submission, or request one through LinkedIn. A Viewer account can read and export. A Manager account is needed to generate, edit, approve and publish.

## Contents

- [Overview](#overview)
- [Problem statement](#problem-statement)
- [Solution and approach](#solution-and-approach)
- [Try it](#try-it)
- [Key features](#key-features)
- [Screenshots](#screenshots)
- [Technology stack](#technology-stack)
- [System architecture](#system-architecture)
- [Database schema](#database-schema)
- [Roster generation](#roster-generation)
- [Validation and conflict handling](#validation-and-conflict-handling)
- [Single-resource and multi-resource brands](#single-resource-and-multi-resource-brands)
- [Backup recommendations](#backup-recommendations)
- [Authentication and roles](#authentication-and-roles)
- [Demo data and scenarios](#demo-data-and-scenarios)
- [Local installation](#local-installation)
- [Environment variables](#environment-variables)
- [Deployment](#deployment)
- [Testing](#testing)
- [API](#api)
- [Tell us how you think](#tell-us-how-you-think)
- [Limitations and future work](#limitations-and-future-work)
- [Author](#author)

## Overview

ORBITAL keeps the workforce records (employees, pods, brands, processes, allocations and rules), builds a month of assignments from them, reports every requirement it cannot meet, and lets a manager resolve those gaps.

## Problem statement

Most brands depend on one person for all their processes, a few share two or three people, and each process has its own operating calendar. A single weekly off or leave request can leave a client uncovered, and a change for one employee can affect several brands. The hard part is not drawing a calendar but knowing whether every required slot is covered, and why not when it isn't.

## Solution and approach

- **Schedule brand-processes, not brands.** Customer Support and NDR for the same brand can have different calendars, staffing levels and people.
- **Generate with deterministic rules.** The same inputs give the same roster, and each choice can be explained. No AI or machine learning model is used.
- **Validate separately.** A validation pass re-checks the roster after generation, edits and data changes.
- **Report gaps instead of hiding them.** Staffing minimums and approved leave are never relaxed to fill a slot.
- **Keep judgement with people.** Leave, comp-offs, backups and publishing are human decisions.

| Trade-off | Chosen | Given up |
|---|---|---|
| Greedy scheduler instead of a solver | Simple, fast, explainable | No guarantee of the best possible roster |
| Percentage capacity instead of shift hours | Easy to model shared staff | No time-of-day overlap checks |
| New version on each regeneration | History is preserved | Manual edits and approved backups are not carried over |
| Publishing blocked by any conflict | No invalid published roster | No "publish with accepted risk" option |

## Try it

After signing in with a Manager account:

1. **Roster operations** (bottom right): choose a month, generate a roster, then review coverage and conflicts. Generating again creates a new version and keeps the old one.
2. **Roster Orbit → Schedule Matrix**: switch between the company/pod roster, brand/process coverage and one employee. Filter by pod, brand or process. Select a day cell to add or remove an assignment.
3. **Conflict Radar**: inspect gaps, find backups, then approve or reject them.
4. **Manage data** (bottom left): edit records, approve leave or a comp-off date, then check the roster again.
5. **Export CSV** from the roster screens.

## Key features

- Records for employees, pods, pod leads, brands, processes, allocations, operating rules, staffing requirements, weekly offs, holidays, leave, comp-offs and preferred days off.
- Monthly roster generation with versions.
- Company, pod, brand, process and employee views.
- Manual assignment editing with validation.
- Coverage and conflict reporting; publishing only when there are no conflicts.
- Same-process backup suggestions with manager approval.
- CSV export with names, brand, process, allocation and source.
- Viewer, Manager and Admin roles enforced by the server.
- Planet-and-moon navigation built with Three.js.

## Screenshots

The repository has no screenshots yet. Please use the live application.

## Technology stack

| Layer | Technology | Why |
|---|---|---|
| Frontend | React 19, TypeScript, Vite | Typed components and fast builds |
| Interface | Three.js (React Three Fiber, drei), CSS, Tailwind CSS | 3D navigation over ordinary data screens |
| Backend | Python, FastAPI, Pydantic | Request validation and clear route definitions; Python suits scheduling logic |
| Data access | SQLAlchemy 2, psycopg 3 | One model layer for PostgreSQL and SQLite tests |
| Database | PostgreSQL (Supabase) | Relational data with constraints |
| Security | Argon2 password hashing | Passwords are never stored in plain text |
| Hosting | Vercel (frontend), Render (backend) | Deployed from the Git repository |
| Tests | pytest | Scheduler, validator, editing and authentication tests |

## System architecture

```mermaid
flowchart LR
    U[Browser: React app] -->|HTTPS, access token| A[FastAPI]
    A --> G[Role guard]
    G --> R[API routes]
    R --> S[Scheduler and validator]
    R --> B[Backup service]
    R --> D[(PostgreSQL)]
    S --> D
    B --> D
```

```
backend/
  app/scheduler/engine.py          generation, validation, coverage
  app/services/backup_service.py   backup suggestions and approval
  app/api/routes/                  REST endpoints
  app/models/  app/schemas/        database and request models
  app/auth.py                      sign-in, sessions, roles
  scripts/                         seeds and first admin
  tests/
frontend/src/                      React application
```

## Database schema

```mermaid
erDiagram
    PODS ||--o{ EMPLOYEES : contains
    PODS ||--o| POD_LEADS : "led by"
    EMPLOYEES ||--o{ POD_LEADS : serves
    BRANDS ||--o{ BRAND_PROCESSES : has
    PROCESSES ||--o{ BRAND_PROCESSES : "offered as"
    EMPLOYEES ||--o{ EMPLOYEE_ALLOCATIONS : holds
    BRAND_PROCESSES ||--o{ EMPLOYEE_ALLOCATIONS : "staffed by"
    BRAND_PROCESSES ||--o| OPERATING_RULES : follows
    BRAND_PROCESSES ||--o{ STAFFING_REQUIREMENTS : requires
    EMPLOYEES ||--o{ EMPLOYEE_WEEKLY_OFFS : has
    EMPLOYEES ||--o{ EMPLOYEE_OFF_PREFERENCES : prefers
    EMPLOYEES ||--o{ LEAVE_REQUESTS : requests
    EMPLOYEES ||--o{ COMP_OFFS : earns
    ROSTERS ||--o{ ROSTER_ASSIGNMENTS : contains
    ROSTERS ||--o{ ROSTER_CONFLICTS : reports
    ROSTERS ||--o{ BACKUP_RECOMMENDATIONS : suggests
```

`public_holidays` applies by date. `app_users` and `app_sessions` hold sign-in data.

## Roster generation

For each day of the month:

1. Find the brand-processes that operate that day, using their calendar, closed weekdays, Sunday and holiday flags and effective dates.
2. Find the minimum staff. A weekday-specific requirement overrides the every-day one; the default is 1.
3. Order the processes by scarcity (eligible people minus required people), so the hardest are filled first. This order is computed once per day.
4. For each process, keep eligible people: active, validly allocated, not on a weekly off, approved leave or comp-off, and within 100% daily capacity.
5. Rank them: no preferred day off first, then lowest load that day, smallest allocation, fewest days worked this month, name and id.
6. Assign up to the minimum. Record a coverage gap for any shortfall.

A preferred day off is soft: it is overridden only when coverage needs it, and the assignment is marked `PREF_OVERRIDE`. A weekly off is always mandatory.

**365-day cover** uses calendar type `ALL_DAYS`, works Sundays, works public holidays and no closed weekdays. It needs at least two people with different weekly offs.

## Validation and conflict handling

The validator runs after generation, after roster edits and after data changes (latest version of current and future months). It shares the calendar and availability functions with the scheduler, so both read the rules the same way.

It reports coverage gaps; assignments that clash with a weekly off, approved leave or comp-off; invalid allocations; more than 100% load; inactive employees; assignments on closed days; and processes with no operating rule. An assignment rejected for availability, allocation, inactivity or a closed day does not count as coverage.

A manual assignment that breaks a rule is refused before it is saved. A roster with any conflict cannot be published.

## Single-resource and multi-resource brands

Both use the same allocation model, so no special code path is needed. With one allocated person, any absence creates a gap. With several, another person allocated to the same process is scheduled automatically. A colleague who handles a different process is not assumed to be able to cover it.

## Backup recommendations

For each gap, a manager can request suggestions. Candidates are available people with spare capacity who already work the **same process**, on this brand or another, ranked by usable capacity. Nothing changes until a Manager approves; approval re-checks availability, capacity and whether the gap still exists. Permanent allocations are not modified.

A suggestion with partial capacity (for example 50%) counts as one person, so check the percentage before approving. Preferred days off are not considered for backups.

## Authentication and roles

Email and password sign-in (Argon2), a short-lived access token, an HttpOnly refresh cookie and a temporary lockout after 5 failed attempts.

| Role | Can do |
|---|---|
| Viewer | Read data and rosters, export |
| Manager | Also edit data, generate, validate, approve and publish |
| Admin | Also create, deactivate and re-role users, and issue 30-minute reset links |

The server enforces these roles; hiding controls in the interface is only a convenience.

## Demo data and scenarios

`backend/scripts/seed_assessment.py` fills an **empty** database and refuses to run if any brand or employee exists. These figures describe the seed script; data in the live application may have been edited.

| Item | Value |
|---|---|
| Employees / pods (each with a lead) | 36 / 6 |
| Brands | 30: 24 single-resource (80%), 6 with three people |
| Processes | 3: Customer Support, Abandoned Cart Conversions, NDR |
| Brand-processes / allocations | 42 / 48 |

| Scenario | In the seed |
|---|---|
| 365-day operation | Customer Support for brands 25–30 |
| Other calendars | Weekdays only, and a calendar closed on Sundays and public holidays |
| Day-specific staffing | Brand 25 support needs 2 people on Wednesdays |
| Shared employees | Six people own two single-resource brands each at 50% |
| Weekly offs | Vary by employee |
| Public holiday | 26 January 2027 |
| Comp-off | 7 January 2027; a colleague covers |
| Intentional gap | Demo Brand 02 support, 12–13 January 2027, sole owner on leave |

Generating January 2027 on a fresh seed gives exactly those 2 coverage gaps (99.8% coverage). Backup suggestions are available for both days at 50% capacity.

`scripts/seed_demo.py` is an older, smaller sample that produces many gaps and is not recommended for evaluation.

## Local installation

Requires Python, Node.js and an empty PostgreSQL database. Commands are for PowerShell.

```powershell
git clone https://github.com/shravanipatane/orbital
cd orbital\backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
copy .env.example .env      # then edit the values
.\.venv\Scripts\python.exe -m scripts.seed_assessment    # optional demo data
.\.venv\Scripts\python.exe -m scripts.create_admin
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload
```

In a second terminal, from the `orbital` folder:

```powershell
cd frontend
npm ci
copy .env.example .env
npm run dev
```

Open http://localhost:5173. If the 3D packages are not found, also run `npm ci` in the project root.

## Environment variables

| File | Variable | Purpose |
|---|---|---|
| `backend/.env` | `DATABASE_URL` | PostgreSQL connection string |
| `backend/.env` | `AUTH_SECRET` | Random string of at least 32 characters for signing tokens |
| `backend/.env` | `FRONTEND_ORIGIN` | Exact frontend URL, used for CORS and cookie security |
| `frontend/.env` | `VITE_API_BASE_URL` | Backend URL, read at build time |

Create each `.env` from the `.env.example` beside it. Never commit `.env` files. `create_admin` prompts for an email and password, or reads the optional `ADMIN_EMAIL` and `ADMIN_PASSWORD`.

## Deployment

**Backend (Render)**
- Root directory `backend`
- Build: `pip install -r requirements.txt`
- Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Set `DATABASE_URL`, `AUTH_SECRET` and `FRONTEND_ORIGIN`
- Health check: `/api/health`

**Frontend (Vercel)**
- Root directory `frontend`
- Build: `npm run build`, output `dist`
- Set `VITE_API_BASE_URL`, then redeploy

**Database (Supabase):** missing tables are created when the backend starts (there is no migration tool). Enable row level security on all of them, so Supabase's public Data API cannot read them:

```sql
do $$
declare t record;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;
```

## Testing

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest tests
cd ..\frontend
npm run build
```

Verified on 23 December 2026: **23 backend tests passed**, and the TypeScript check and production build succeeded. Tests use in-memory SQLite. There are no automated browser tests or PostgreSQL integration tests.

## API

All routes need a signed-in user except `/`, `/api/health` and login, refresh, logout and reset. Changes need Manager or Admin; `/api/users` needs Admin.

| Methods | Path |
|---|---|
| GET | `/`, `/api/health` |
| POST | `/api/auth/login`, `/api/auth/refresh`, `/api/auth/logout`, `/api/auth/reset` |
| GET | `/api/auth/me` |
| GET, POST | `/api/users` |
| PATCH | `/api/users/{user_id}` |
| POST | `/api/users/{user_id}/reset-link` |
| GET, POST | `/api/employees/`, `/api/pods/` |
| GET, PATCH, DELETE | `/api/employees/{employee_id}` |
| GET | `/api/pods/{pod_id}` |
| GET, POST | `/api/brands`, `/api/processes`, `/api/pod-leads`, `/api/brand-processes`, `/api/allocations` |
| PATCH, DELETE | `/api/allocations/{allocation_id}` |
| GET, POST | `/api/operating-rules`, `/api/staffing-requirements`, `/api/weekly-offs`, `/api/off-preferences`, `/api/holidays` |
| GET, POST | `/api/leaves`, `/api/comp-offs` |
| PATCH | `/api/leaves/{leave_id}` |
| POST | `/api/comp-offs/{comp_off_id}/approve` |
| PATCH, DELETE | `/api/admin/{kind}/{item_id}` |
| POST | `/api/rosters/generate` |
| GET | `/api/rosters`, `/api/rosters/{roster_id}` |
| GET, POST | `/api/rosters/{roster_id}/assignments` |
| DELETE | `/api/rosters/{roster_id}/assignments/{assignment_id}` |
| GET | `/api/rosters/{roster_id}/conflicts`, `/coverage`, `/export.csv` |
| POST | `/api/rosters/{roster_id}/validate`, `/publish` |
| GET, POST | `/api/rosters/{roster_id}/backup-recommendations` |
| POST | `/api/rosters/{roster_id}/backup-recommendations/{recommendation_id}/approve`, `/reject` |

## Tell us how you think

### 1. How did you model employees, brands, processes, pods, and their relationships?

Employees belong to pods, and each pod has a lead. Brands and processes are many-to-many through `brand_processes`, which is the unit that gets scheduled and owns its calendar and staffing level. Allocations link employees to brand-processes with a percentage and validity dates. This lets one person serve several brands, several people share one process, and assignments change without code changes.

### 2. How does your system generate a roster and determine whether it satisfies the required constraints?

For each day it opens the brand-processes whose calendars require cover, fills the scarcest first from eligible people, and records any shortfall. A separate validation pass then re-checks every assignment and every required slot. The roster is marked validated only if no conflict remains. The method is a greedy heuristic, so a reported gap does not prove that no possible arrangement exists.

### 3. How did you handle the difference between single-resource brands and brands with multiple employees?

With the same model: the difference is only the number of allocations. A single-resource brand has no automatic fallback. In a multi-resource brand, someone allocated to the same process can be scheduled in place of an absent colleague, while different processes are not treated as interchangeable.

### 4. What happens when an employee manages all processes for a brand but is unavailable on a required working day?

Approved leave removes them from every one of those processes, and each uncovered process appears as its own gap with date, required and actual staff. Publishing is blocked. The manager can request backups from people who work the same process, on any brand, and approve one per process. If nobody qualifies, the gap stays open until the manager adds a cross-trained allocation or takes it up with the client.

### 5. How does your system handle conflicting requirements or insufficient staffing?

Mandatory rules win: coverage never overrides a weekly off or approved leave, and nobody exceeds 100% capacity. Coverage does override a preferred day off, and that is marked. When people run out, the system keeps the gap visible instead of lowering the requirement.

### 6. Which parts of the process did you automate, and which did you leave under human control? Why?

Automated: generation, validation, conflict detection and backup suggestions, because they are repetitive and easy to get wrong by hand. Human: allocations, leave and comp-off approval, manual edits, backup approval and publishing, because they depend on skills, client context and fairness that the data does not capture.

### 7. If the company doubled its team and brand count, what would you change about your solution?

I would batch database queries and add pagination and indexes, run generation as a background job, introduce database migrations, and replace the greedy pass with a constraint solver such as OR-Tools CP-SAT that optimises across the whole month.

### 8. If you had one additional week to work on this, what would you improve first?

Each conflict would get a concrete suggested fix, because that is where a manager spends time. Next, I would carry manual edits and approved backups into new versions, and distribute weekly offs more fairly. Pod-lead approval would follow.

## Limitations and future work

- Greedy scheduling can miss a solution that a solver would find.
- Capacity is a daily percentage; there are no shifts or hours.
- New roster versions do not copy manual edits or approved backups.
- A published roster is not locked against later edits.
- An assignment that becomes invalid stays flagged until a manager removes it.
- Fair distribution of weekly offs and pod-lead approval are not implemented.
- There is no email notification or migration tool.
- The refresh cookie is cross-site, so browsers that block third-party cookies sign users out on reload.
- The screens labelled "AI Intelligence" are rule-based; no AI model is connected.

## Author

**Shravani Patane** — [LinkedIn](https://www.linkedin.com/in/shravani-patane/) · [GitHub](https://github.com/shravanipatane)
