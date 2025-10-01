AI Finance Dashboard — Onboarding Guide
======================================

This guide helps a new developer or reviewer start the project locally, run tests, exercise key features, and troubleshoot common issues. It targets Windows (PowerShell), but commands are easy to adapt for macOS / Linux.

Prerequisites
-------------
- Git installed and a clone of this repository.
- Python 3.10+ (3.11 recommended)
- Node.js 16+ (18+ recommended) and npm
- Optional: Docker / Docker Desktop for running services in containers

Repository layout (top-level)
-----------------------------
- backend/  — FastAPI backend (Python)
- frontend/ — React + Vite frontend (JavaScript)

Quick checklist
---------------
1. Start backend
2. Start frontend
3. Open the app in the browser and try demo account flows
4. Run unit tests (backend + frontend)
5. (Optional) Run Playwright E2E

1) Prepare environment (Windows PowerShell)
------------------------------------------
Open PowerShell and run:

```powershell
# verify versions
python --version
node --version
npm --version
```

If you don't have Python/Node installed, install them from the official installers or via package managers.

2) Start backend
-----------------
Change into the backend folder, create and activate a virtual environment, install dependencies, and run the app.

```powershell
cd .\backend
python -m venv .venv
. .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
# if you need only lightweight deps (faster), you can use requirements-light.txt
# pip install -r requirements-light.txt

# set environment variables for local dev (PowerShell syntax)
$env:DEBUG_MAIL = '1'        # optional: enables /auth/outbox for dev token inspection
$env:RATE_WINDOW_SECS = '60' # optional rate limit tuning

# run the app
uvicorn app.main:app --reload --port 8000
```

What to watch:
- Console output for startup errors (missing dependency, import errors).
- If you changed models, ensure migrations are applied. This project uses SQLAlchemy; migrations may be manual or light-weight — check `backend/app/db.py`.

3) Start frontend
------------------
Open another PowerShell terminal and run:

```powershell
cd .\frontend
npm install
npm run dev
```

Vite will start (default port 5173). Open http://localhost:5173 in your browser.

4) Quick manual checks in the running app
----------------------------------------
- Sign up / Register or use demo accounts via the demo endpoints (/auth/demo_setup, /auth/demo_login).
- On the Privacy page:
  - Click "Export my data" to download JSON of your data (calls `/privacy/export`).
  - Click "Send verification" — the server persists a token but does not return it. In dev, visit `/auth/outbox` on the backend to inspect the token (or use the Privacy modal which fetches outbox).
  - Use the verification modal to paste the token and click Verify.
- CSV Import: Go to the Transactions page and try importing a CSV. The backend supports partial commits and reports per-row results.

Smart Goals (new)
------------------
This project includes a Small Smart Goals feature. Use the API under `/goals` to create goals and generate a simple plan based on your recent transactions. Quick examples:

- Create a goal: POST /goals/ (Authorization: Bearer <token>)
- Get plan:     GET  /goals/{id}/plan
- Contribute:   POST /goals/{id}/contribute { amount: <number> }

Suggestions and monthly saving hints are persisted in the `goals` table as JSON. The planner uses recent transactions (default 90-day lookback) to suggest categories to trim.

5) Run tests
-----------

Backend (pytest):

```powershell
cd .\backend
. .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
pytest -q
```

Note: some backend tests are async and rely on `pytest-asyncio`. Install backend requirements (which include `pytest-asyncio`) into the backend venv before running tests.

Frontend (Vitest):

```powershell
cd .\frontend
npm install
npm test -- --run
```

6) Run Playwright E2E (optional)
--------------------------------
Playwright E2E tests require both backend and frontend to be running. If you prefer a containerized approach, see the project's Dockerfile in `backend/` and craft a docker-compose that starts both services.

To run Playwright tests locally (dev servers running):

```powershell
cd .\frontend
npx playwright test
```

If a test needs to read dev tokens, ensure the backend is started with `DEBUG_MAIL=1` so `/auth/outbox` is available.

7) Inspecting the database and logs
----------------------------------
- The backend uses SQLite/MySQL/Postgres depending on configuration. Check `backend/app/db.py` and environment to see the DB URL.
- For quick inspections, if using SQLite, open the file with a SQLite client. If using Postgres, use `psql` or a GUI.
- Logs: watch the terminal where `uvicorn` is running for incoming requests and errors.

8) Troubleshooting common issues
--------------------------------
- CORS errors in browser: ensure backend CORS settings allow Vite origin (http://localhost:5173).
- Port conflicts: default backend 8000, frontend 5173 — ensure no conflict.
- Missing env vars: set `VITE_API_BASE` in `frontend/.env` or use the defaults in the code.
- Token issues: the send endpoint no longer returns token; use `/auth/outbox` when `DEBUG_MAIL=1`.

9) Developer workflow
---------------------
- Add features: implement on a feature branch, add unit tests (pytest for backend, Vitest + React Testing Library for frontend), run linting/formatting.
- Running linters/formatters: project does not ship a centralized script, but please use `prettier` / `eslint` for frontend and `black` / `flake8` / `isort` for Python if you add them.
- PRs: open PRs against the main branch, include tests for new behavior.

10) Who to contact / next steps
- If you get stuck, check issues or reach out to the repo maintainer.

---
This file is a living document. If you'd like, I can add a short `README.md` at the repo root that points to this onboarding guide and includes one-line start commands.
