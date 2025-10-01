import os
import sys
import pytest
import httpx

# make sure backend/app is on sys.path so `import app` works when running pytest from backend/
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from app.main import app
from app.db import SessionLocal, Transaction, User

client = httpx.Client(app=app, base_url="http://testserver")


async def test_import_persists_transactions(async_client):
    # ensure demo setup exists
    await async_client.post('/auth/demo_setup')
    # get demo token
    r = await async_client.post('/auth/demo_setup')
    data = r.json()
    token = data.get('access_token')
    assert token

    payload = {
        'transactions': [
            { 'id': 'import-test-1', 'date': '2025-01-02', 'merchant_name': 'Imported Coffee', 'amount': -3.5 }
        ]
    }

    headers = { 'Authorization': f'Bearer {token}' }
    r = await async_client.post('/transactions/import', json=payload, headers=headers)
    assert r.status_code == 200
    j = r.json()
    assert j.get('status') == 'ok'

    # verify in DB
    db = SessionLocal()
    try:
        tx = db.query(Transaction).filter_by(id='import-test-1').first()
        assert tx is not None
        assert tx.merchant_name == 'Imported Coffee'
    finally:
        db.close()


async def test_import_partial_success(async_client):
    # ensure demo_setup exists and get token
    await async_client.post('/auth/demo_setup')
    r = await async_client.post('/auth/demo_setup')
    token = r.json().get('access_token')

    payload = {
        'transactions': [
            { 'id': 'import-bad-1', 'date': '2025-01-03', 'merchant_name': 'Bad Row', 'amount': 'not-a-number' },
            { 'id': 'import-good-1', 'date': '2025-01-04', 'merchant_name': 'Good Row', 'amount': -12.0 }
        ]
    }

    headers = { 'Authorization': f'Bearer {token}' }
    r = await async_client.post('/transactions/import', json=payload, headers=headers)
    assert r.status_code == 200
    j = r.json()
    assert j.get('status') == 'ok'
    results = j.get('results') or []
    # expect one error and one ok
    statuses = { res['row']: res['status'] for res in results }
    assert statuses[0] == 'error'
    assert statuses[1] == 'ok'

    # verify good tx in DB
    db = SessionLocal()
    try:
        tx = db.query(Transaction).filter_by(id='import-good-1').first()
        assert tx is not None
        assert tx.merchant_name == 'Good Row'
    finally:
        db.close()
