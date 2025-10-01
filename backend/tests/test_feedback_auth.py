import pytest
import httpx
from app.main import app
from app.db import SessionLocal, Feedback, Transaction, User
from app.security import create_access_token, get_password_hash

client = httpx.Client(app=app, base_url="http://testserver")


def setup_test_user(db):
    # ensure user exists
    u = db.query(User).filter_by(email='test-user@example.com').first()
    if not u:
        u = User(email='test-user@example.com', hashed_password=get_password_hash('password'), name='Test')
        db.add(u)
        db.commit()
        db.refresh(u)
    return u


async def test_feedback_records_user_id(async_client):
    db = SessionLocal()
    try:
        # create test user and token
        user = setup_test_user(db)
        token = create_access_token({'sub': user.email})

        # ensure transaction is present
        tx = db.query(Transaction).filter_by(id='test-tx-123').first()
        if not tx:
            tx = Transaction(id='test-tx-123', merchant_name='Test Shop', amount=10.0)
            db.add(tx)
            db.commit()

        # post feedback with Authorization header
        res = await async_client.post('/transactions/feedback', json={
            'transaction_id': 'test-tx-123',
            'category': 'Groceries',
            'merchant_name': 'Test Shop',
            'merchant_description': 'bag of apples',
            'amount': 10.0
        }, headers={'Authorization': f'Bearer {token}'})
        assert res.status_code == 200
        assert res.json().get('status') == 'ok'

        # verify feedback row exists and user_id is set
        fb = db.query(Feedback).filter_by(transaction_id='test-tx-123').order_by(Feedback.id.desc()).first()
        assert fb is not None
        assert fb.user_id == user.id
        assert fb.merchant_description == 'bag of apples'
        assert fb.amount == 10.0
    finally:
        db.close()
