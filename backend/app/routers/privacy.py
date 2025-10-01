from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from ..db import SessionLocal, Consent, User, Transaction, Feedback
from typing import Optional
from ..security import verify_token

router = APIRouter(prefix='/privacy')

class ConsentIn(BaseModel):
    consent_text: str

@router.post('/consent')
def post_consent(payload: ConsentIn, authorization: Optional[str] = None):
    # require auth to store consent, associate with user
    if not authorization:
        raise HTTPException(status_code=401, detail='missing Authorization')
    parts = authorization.split()
    if len(parts) != 2 or parts[0].lower() != 'bearer':
        raise HTTPException(status_code=401, detail='invalid Authorization')
    token = parts[1]
    payload_token = verify_token(token)
    if not payload_token:
        raise HTTPException(status_code=401, detail='invalid token')
    email = payload_token.get('sub')
    if not email:
        raise HTTPException(status_code=401, detail='invalid token')
    db = SessionLocal()
    user = db.query(User).filter_by(email=email).first()
    if not user:
        db.close()
        raise HTTPException(status_code=404, detail='user not found')
    c = Consent(user_id=user.id, consent_text=payload.consent_text)
    db.add(c)
    db.commit()
    db.close()
    return {'status': 'ok'}

@router.get('/consent')
def get_consent(authorization: Optional[str] = None):
    if not authorization:
        return {'consents': []}
    parts = authorization.split()
    if len(parts) != 2 or parts[0].lower() != 'bearer':
        return {'consents': []}
    token = parts[1]
    payload_token = verify_token(token)
    if not payload_token:
        return {'consents': []}
    email = payload_token.get('sub')
    db = SessionLocal()
    user = db.query(User).filter_by(email=email).first()
    if not user:
        db.close()
        return {'consents': []}
    rows = db.query(Consent).filter_by(user_id=user.id).all()
    db.close()
    return {'consents': [{'consent_text': r.consent_text, 'created_at': r.created_at.isoformat()} for r in rows]}


@router.get('/export')
def export_data(authorization: Optional[str] = None):
    """Export user's transactions and feedback as JSON. Requires Authorization header."""
    if not authorization:
        raise HTTPException(status_code=401, detail='missing Authorization')
    parts = authorization.split()
    if len(parts) != 2 or parts[0].lower() != 'bearer':
        raise HTTPException(status_code=401, detail='invalid Authorization')
    token = parts[1]
    payload_token = verify_token(token)
    if not payload_token:
        raise HTTPException(status_code=401, detail='invalid token')
    email = payload_token.get('sub')
    db = SessionLocal()
    try:
        user = db.query(User).filter_by(email=email).first()
        if not user:
            raise HTTPException(status_code=404, detail='user not found')
        # gather transactions and feedback
        txs = []
        for t in user.accounts:
            for tx in db.query(Transaction).filter_by(account_id=t.id).all():
                txs.append({
                    'id': tx.id,
                    'account_id': tx.account_id,
                    'date': tx.transaction_date.isoformat() if tx.transaction_date else None,
                    'merchant_name': tx.merchant_name,
                    'amount': tx.amount,
                    'category_manual': tx.category_manual,
                    'category_predicted': tx.category_predicted,
                })
        fbs = []
        rows = db.query(Feedback).filter_by(user_id=user.id).all()
        for f in rows:
            fbs.append({
                'id': f.id,
                'transaction_id': f.transaction_id,
                'category': f.category,
                'merchant_name': f.merchant_name,
                'amount': f.amount,
                'created_at': f.created_at.isoformat() if f.created_at else None,
            })
        return {'transactions': txs, 'feedback': fbs}
    finally:
        db.close()
