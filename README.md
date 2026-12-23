# ORBITAL: Smart Roster Management

## Setup
1. `backend\.env`: `DATABASE_URL` (your PostgreSQL) and `MANAGER_KEY`.
2. Backend: `cd backend; python -m venv .venv; .\.venv\Scripts\python.exe -m pip install fastapi "uvicorn[standard]" sqlalchemy pydantic-settings "psycopg[binary]" email-validator pytest httpx; .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload`
3. Frontend: `npm ci` in the project root and in `frontend`, then `cd frontend; npm run dev`.
4. Tests: `cd backend; .\.venv\Scripts\python.exe -m pytest tests`

## Approach
React front end, FastAPI back end, PostgreSQL. A deterministic scheduler builds the month and a separate validator checks it.

## Assessment questions
1. **Model:** employees belong to pods with a lead. Brands and processes join in brand-processes; allocations link employees to them with a percentage and dates.
2. **Generation and validation:** each operating day, eligible employees (active, not off or on leave, under 100% load) are assigned up to the minimum. The validator rechecks availability, allocation, load, operating days and coverage.
3. **Single and multi-resource brands:** the same allocation model; one allocation or several. Shared work goes to the least loaded, then least often assigned.
4. **Sole employee unavailable:** a coverage gap is recorded and same-process employees from other brands are suggested for manager approval.
5. **Insufficient staffing:** hard rules are never relaxed; the gap is reported. Employee preferences are not modelled yet.
6. **Automation and control:** generation, checking and suggestions are automatic. Backup approval and edits stay with the manager, who knows client context.
7. **Double the size:** add pagination, indexes, background generation, migrations and an optimiser such as OR-Tools.
8. **One more week:** user roles, fair weekly-off planning and backup deduplication.

## What is implemented
- Universe, planet and moon navigation across nine planets.
- Data screens with add, edit, view, search, sorting and pagination. Leave has approve and reject; comp-off records can be added and viewed.
- Roster generation, schedule matrix, versions, coverage, conflicts, backup approval and CSV export.
- AI Intelligence is rule-based. No AI model is connected.
- Workflows run manually. Notifications come from live records; read state stays in the browser.

## Sign in and roles
Set AUTH_SECRET (32+ random characters), DATABASE_URL and FRONTEND_ORIGIN in the backend, and VITE_API_BASE_URL in the frontend.
Create the first admin: `cd backend; .\.venv\Scripts\python.exe -m scripts.create_admin`.
Viewer reads and exports. Manager can also change workforce data. Admin can also manage users.
Forgot password: an Admin issues a 30-minute reset link.

## Known limitations
No email sending, no migration tool, login lockout is per account only. Some edit buttons still show to Viewers; the server refuses the action.
