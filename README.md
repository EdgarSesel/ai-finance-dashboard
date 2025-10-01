AI Finance Dashboard
=====================

A demo personal-finance web application (FastAPI backend + React + Vite frontend) intended as an interactive example for importing transactions, exploring a transactions editor, and experimenting with a simple AI categorizer.

At a glance
-----------
- FastAPI backend with modular routers and SQLAlchemy models (under `backend/app`).
- React + Vite frontend (under `frontend/`) using Material UI components.
- Guided interactive tour (react-joyride) to walk new users through core flows.
- CSV import, transaction editing & corrections, export/privacy controls, and demo onboarding endpoints.

Key functionality
-----------------
- Authentication: minimal token-based flow for demo and quick testing. Demo endpoints (`/auth/demo_setup`) create a seeded demo user and transactions for onboarding.
- CSV Import: import transactions via the Privacy / Transactions pages to seed data.
- Transactions UI: view, edit, and suggest categories for transactions.
- Dashboard: quick KPIs and charts summarizing transactions.
- Privacy & Export: export your data and use a verification flow. The backend supports a dev-only outbox (`/auth/outbox`) to inspect verification tokens when `DEBUG_MAIL=1`.
- Optional ML trainer: categorization trainer exists but is protected against import-time crashes when optional ML dependencies are missing.

Quickstart (local)
-------------------
Prerequisites:
- Python 3.10+ (3.11 recommended)
- Node.js 16+ (18+ recommended)

Start backend (PowerShell):

```powershell
cd .\backend
python -m venv .venv
. .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
$env:DEBUG_MAIL = '1'  # optional: enables /auth/outbox for dev token inspection
uvicorn app.main:app --reload --port 8000
```

Start frontend (PowerShell):

```powershell
cd .\frontend
npm install
npm run dev
```

Open the frontend at http://localhost:5173

Useful routes
-------------
- / — Dashboard
- /transactions — Transactions list and editor
- /privacy — Privacy controls, export, and verification

- /goals — Smart Goals API (create/list/update/delete user goals)

Smart Goals
------------------
The backend exposes a small Smart Goals API under `/goals` that lets users create financial goals and receive a lightweight, rule-based plan generated from recent transactions. Endpoints:

- POST /goals/               — create a new goal (requires Authorization Bearer token)
- GET  /goals/               — list goals for the current user
- GET  /goals/{id}           — get goal details
- POST /goals/{id}/contribute — record a contribution toward the goal
- GET  /goals/{id}/plan      — request the AI-generated plan (savings per month + category suggestions)

The planner analyzes recent transactions (last 90 days by default) and suggests areas to trim spending to meet your target. Suggestions are persisted on the `Goal` record as JSON. See `backend/app/routers/goals.py` and `backend/app/crud.py` for implementation details.

Developer & testing notes
-------------------------
- Backend tests: run `pytest` in `backend/`.
	- Note: async tests use `pytest-asyncio`. Ensure you installed backend requirements (which include `pytest-asyncio`) into the backend virtualenv before running tests.
- Frontend tests: run `npm test` (Vitest) in `frontend/`.
- Playwright E2E: located under `frontend/e2e` — requires both servers running.

Troubleshooting
---------------
- If the backend crashes at import time, optional ML dependencies may be missing. The ML router now uses lazy imports; install ML packages to enable retrain functionality.
- Tour step targets are driven by `data-tour` attributes in the frontend. Move or add `data-tour` attributes to change where steps attach.

More detailed developer onboarding is in `README-ONBOARDING.md`.
