import sys
sys.path.insert(0, '.')
import os
os.environ['SKIP_DB_SEED'] = '1'
from fastapi.testclient import TestClient
from app.main import app
from app.db import SessionLocal, User, Transaction, Feedback, init_db
from app.security import create_access_token, get_password_hash

client = TestClient(app)

def setup_test_user(db):
    u = db.query(User).filter_by(email='test-user@example.com').first()
    if not u:
        u = User(email='test-user@example.com', hashed_password=get_password_hash('password'), name='Test')
        db.add(u)
        db.commit()
        db.refresh(u)
    return u

def run():
    # ensure DB tables exist but do not seed demo users that call bcrypt
    init_db(seed_demo=False)
    db = SessionLocal()
    try:
        user = setup_test_user(db)
        token = create_access_token({'sub': user.email})

        tx = db.query(Transaction).filter_by(id='test-tx-123').first()
        if not tx:
            tx = Transaction(id='test-tx-123', merchant_name='Test Shop', amount=10.0)
            db.add(tx)
            db.commit()

        res = client.post('/transactions/feedback', json={
            'transaction_id': 'test-tx-123',
            'category': 'Groceries',
            'merchant_name': 'Test Shop',
            'merchant_description': 'bag of apples',
            'amount': 10.0
        }, headers={'Authorization': f'Bearer {token}'})
        print('POST /transactions/feedback ->', res.status_code, res.text)
        assert res.status_code == 200 and res.json().get('status') == 'ok'

        fb = db.query(Feedback).filter_by(transaction_id='test-tx-123').order_by(Feedback.id.desc()).first()
        assert fb is not None, 'no feedback row'
        assert fb.user_id == user.id, f'user_id mismatch: {fb.user_id} != {user.id}'
        assert fb.merchant_description == 'bag of apples'
        assert fb.amount == 10.0
        print('TEST PASSED')
    except AssertionError as e:
        print('TEST FAILED:', e)
    except Exception as e:
        print('TEST ERRORED:', type(e), e)
    finally:
        db.close()

if __name__ == '__main__':
    run()
