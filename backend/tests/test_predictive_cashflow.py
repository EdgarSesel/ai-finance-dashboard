import httpx
from httpx import ASGITransport
from backend.app.main import app
from backend.app.db import SessionLocal, Transaction, init_db
from datetime import datetime, timedelta
import uuid

client = httpx.Client(app=app, base_url="http://testserver")


def seed_transactions(days_back=30, count=30):
    db = SessionLocal()
    try:
        # simple daily negative amounts to simulate spending
        now = datetime.utcnow()
        for i in range(days_back):
            d = now - timedelta(days=i+1)
            tx = Transaction(id=str(uuid.uuid4()), account_id='acc-1', transaction_date=d, merchant_name='Mock', amount=-10.0)
            db.add(tx)
        db.commit()
    finally:
        db.close()


async def test_predictive_cashflow_basic(async_client):
    # Ensure DB and demo data exist
    init_db(seed_demo=True)
    # seed predictable transactions
    seed_transactions(days_back=30, count=30)

    resp = await async_client.get('/analytics/predictive_cashflow?days=7&lookback_days=30')
    assert resp.status_code == 200
    j = resp.json()
    assert 'total_forecast' in j
    assert 'daily_estimates' in j
    assert len(j['daily_estimates']) == 7
    # total should equal sum of daily estimates (within rounding)
    total = sum(d['estimate'] for d in j['daily_estimates'])
    assert round(total, 2) == round(j['total_forecast'], 2)
