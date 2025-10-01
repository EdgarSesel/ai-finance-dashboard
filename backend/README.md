AI Finance Backend (Demo)

Plaid sandbox simulator endpoints (for local frontend integration testing):

- GET /auth/link
	- Returns a fake public_token
- POST /auth/exchange
	- Request body: { "public_token": "..." }
	- Returns a fake access_token and item_id
- GET /auth/items/{access_token}/accounts
	- Returns accounts associated with the fake access_token
- GET /transactions/accounts?access_token={access_token}
	- Alternate endpoint to fetch accounts

PowerShell example linking flow:

```powershell
# Get a public token
$pt = (curl http://localhost:8000/auth/link).Content | ConvertFrom-Json
# Exchange for access token
$ex = curl -Method POST -Uri http://localhost:8000/auth/exchange -Body ($pt | ConvertTo-Json) -ContentType 'application/json'
$access = ($ex.Content | ConvertFrom-Json).access_token
# Fetch accounts
curl "http://localhost:8000/transactions/accounts?access_token=$access"
```

These endpoints are for demo purposes only and do not connect to Plaid. They are useful for frontend integration while building the UI.


CI (GitHub Actions)
--------------------

This repository includes a GitHub Actions workflow at `.github/workflows/ci.yml` which runs on push and PRs to `main`/`master`.

- Installs Python dependencies from `backend/requirements.txt`.
- Runs the backend test suite (`pytest`).
- Trains the categorizer model using `app.ml.train_categorizer.train()`.
- Uploads the trained model as an artifact named `categorizer-model` (file: `backend/app/models/categorizer.joblib`).

Retrieving the trained model from the Actions UI:

1. Open the workflow run for the latest commit.
2. After the run completes, open the `Artifacts` section on the run summary and download `categorizer-model`.

You can also run the trainer locally:

```powershell
python -m pip install -r backend/requirements.txt
python -c "from app.ml.train_categorizer import train; train()"
```

CI frontend build artifact
--------------------------

The GitHub Actions workflow also builds the frontend (Vite) and uploads the compiled assets as an artifact named `frontend-build` containing the `frontend/dist` folder.


