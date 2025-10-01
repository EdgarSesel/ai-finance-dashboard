from fastapi import APIRouter, HTTPException, Header
from typing import Optional
from ..security import verify_token
from ..db import SessionLocal, AuditLog, User
import os

router = APIRouter()


def _is_admin_from_header(authorization: Optional[str]) -> Optional[int]:
    if not authorization:
        return None
    parts = authorization.split()
    if len(parts) != 2 or parts[0].lower() != 'bearer':
        return None
    token = parts[1]
    payload = verify_token(token)
    if not payload:
        return None
    email = payload.get('sub')
    if not email:
        return None
    db = SessionLocal()
    try:
        u = db.query(User).filter_by(email=email).first()
        if u and getattr(u, 'is_admin', False):
            return u.id
    finally:
        db.close()
    return None


@router.get('/admin/audit')
def get_audit(authorization: Optional[str] = Header(None, alias='Authorization')):
    admin_id = _is_admin_from_header(authorization)
    if not admin_id:
        raise HTTPException(status_code=403, detail='admin access required')
    db = SessionLocal()
    try:
        rows = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(200).all()
        out = []
        for r in rows:
            out.append({ 'id': r.id, 'action': r.action, 'details': r.details, 'user_id': r.user_id, 'created_at': r.created_at.isoformat() if r.created_at else None })
        return { 'audit': out }
    finally:
        db.close()
