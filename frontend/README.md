# AI Finance Frontend (React + MUI)

Run the frontend during development using Vite. It expects the backend API to be available at `http://localhost:8000` by default, or you can override the API base URL with `VITE_API_BASE`.

PowerShell example:

```powershell
cd frontend
python -m pip install --upgrade pip
# use npm or yarn to install dependencies; if you have npm installed:
npm install
npm run dev
```

To point to a different backend API host, set the env var before starting Vite:

```powershell
$env:VITE_API_BASE = 'http://localhost:8000'
npm run dev
```

This scaffold uses MUI components only — no custom CSS.
