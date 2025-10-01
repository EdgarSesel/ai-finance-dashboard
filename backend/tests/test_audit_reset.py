import os
import sys
import httpx

# make sure backend/app is on sys.path so `import app` works when running pytest from backend/
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))
from app.main import app
from app.db import SessionLocal, AuditLog


async def test_demo_reset_writes_audit(async_client):
    # ensure demo setup exists
    r = await async_client.post('/auth/demo_setup')
    assert r.status_code == 200

    # call demo_reset with dev key
    r2 = await async_client.post('/auth/demo_reset', params={'key': 'dev-reset'})
    assert r2.status_code == 200

    # check audit log was written
    db = SessionLocal()
    try:
        rows = db.query(AuditLog).filter(AuditLog.action == 'demo_reset').order_by(AuditLog.created_at.desc()).limit(5).all()
        assert len(rows) >= 1
    finally:
        db.close()
