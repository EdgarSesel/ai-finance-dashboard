import os
import sys
import pytest
import httpx

# make sure backend/app is on sys.path so `import app` works when running pytest from backend/
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from app.main import app
from app.db import SessionLocal, User, Transaction, Account

client = httpx.Client(app=app, base_url="http://testserver")


def get_user_by_email(email):
    db = SessionLocal()
    try:
        return db.query(User).filter_by(email=email).first()
    finally:
        db.close()


def get_tx(txid):
    db = SessionLocal()
    try:
        return db.query(Transaction).filter_by(id=txid).first()
    finally:
        db.close()


async def test_demo_setup_creates_user_and_transactions(async_client):
    # ensure clean state by calling demo_reset
    r = await async_client.post('/auth/demo_reset', params={'key': 'dev-reset'})
    assert r.status_code == 200

    # call demo_setup
    r = await async_client.post('/auth/demo_setup')
    assert r.status_code == 200
    data = r.json()
    assert 'access_token' in data

    # demo user exists
    user = get_user_by_email('demo@local')
    assert user is not None

    # transactions created
    tx1 = get_tx('tx-demo-1')
    tx2 = get_tx('tx-demo-2')
    assert tx1 is not None
    assert tx2 is not None

    # calling demo_setup again should be idempotent
    r2 = await async_client.post('/auth/demo_setup')
    assert r2.status_code == 200


async def test_demo_reset_requires_key(async_client):
    r = await async_client.post('/auth/demo_reset')
    assert r.status_code == 403
    # calling with key works
    r2 = await async_client.post('/auth/demo_reset', params={'key': 'dev-reset'})
    assert r2.status_code == 200
