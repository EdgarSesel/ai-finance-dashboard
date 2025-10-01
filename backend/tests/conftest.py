import os
import pathlib

# ensure a fresh sqlite file for tests to avoid persistent state from previous runs
root = pathlib.Path(__file__).resolve().parents[1]
db_path = root / 'dev.db'
try:
    if db_path.exists():
        db_path.unlink()
except Exception:
    pass

import sys
import pytest
import httpx

# make sure backend package is importable
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))
from app.main import app


@pytest.fixture
async def async_client():
    async with httpx.AsyncClient(app=app, base_url="http://testserver") as ac:
        yield ac
