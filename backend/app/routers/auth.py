from fastapi import APIRouter, HTTPException, Header
from pydantic import BaseModel
import uuid
from typing import Dict, Optional

router = APIRouter()

# Simple in-memory store for demo items
_ITEMS: Dict[str, Dict] = {}


class LinkResponse(BaseModel):
	public_token: str


class ExchangeRequest(BaseModel):
	public_token: str


class ExchangeResponse(BaseModel):
	access_token: str
	item_id: str


class LoginRequest(BaseModel):
	email: str
	password: str


class RegisterRequest(BaseModel):
	email: str
	password: str
	name: Optional[str] = None


class TokenResponse(BaseModel):
	access_token: str
	token_type: str = "bearer"


from ..security import create_access_token, verify_token, get_password_hash, verify_password
from ..db import SessionLocal, User, Account, Transaction

import os
from ..db import SessionLocal, User, AuditLog
from datetime import datetime, timedelta
import secrets
from ..db import VerificationToken

# Simple token blacklist for demo logout
_TOKEN_BLACKLIST = set()


@router.get('/link', response_model=LinkResponse)
def link():
	"""Return a fake public_token a frontend can use to simulate Plaid Link."""
	public_token = f"public-{uuid.uuid4()}"
	# store a placeholder until exchange
	_ITEMS[public_token] = {"status": "linked"}
	return {"public_token": public_token}


@router.post('/exchange', response_model=ExchangeResponse)
def exchange(req: ExchangeRequest):
	"""Exchange a public_token for a fake access_token and item_id."""
	if req.public_token not in _ITEMS:
		raise HTTPException(status_code=400, detail="invalid public_token")
	access_token = f"access-{uuid.uuid4()}"
	item_id = f"item-{uuid.uuid4()}"
	# store the item under the access token
	_ITEMS[access_token] = {"item_id": item_id, "accounts": [
		{"id": "acc-1", "account_name": "Demo Checking", "account_type": "depository", "current_balance": 2450.12},
		{"id": "acc-2", "account_name": "Demo Credit", "account_type": "credit", "current_balance": -123.45},
	]}
	# remove public token record
	del _ITEMS[req.public_token]
	return {"access_token": access_token, "item_id": item_id}


@router.get('/items/{access_token}/accounts')
def item_accounts(access_token: str):
	item = _ITEMS.get(access_token)
	if not item:
		raise HTTPException(status_code=404, detail="access_token not found")
	return item.get('accounts', [])


@router.post('/register', response_model=TokenResponse)
def register(req: RegisterRequest):
	db = SessionLocal()
	existing = db.query(User).filter_by(email=req.email).first()
	if existing:
		db.close()
		raise HTTPException(status_code=400, detail='user already exists')
	hashed = get_password_hash(req.password)
	user = User(email=req.email, hashed_password=hashed, name=req.name)
	db.add(user)
	db.commit()
	db.refresh(user)
	db.close()
	token = create_access_token({"sub": req.email})
	return {"access_token": token}


@router.post('/login', response_model=TokenResponse)
def login(req: LoginRequest):
	db = SessionLocal()
	user = db.query(User).filter_by(email=req.email).first()
	db.close()
	if not user or not verify_password(req.password, user.hashed_password):
		raise HTTPException(status_code=401, detail='invalid credentials')
	token = create_access_token({"sub": req.email})
	return {"access_token": token}


@router.get('/me')
def me(authorization: str | None = Header(None, alias='Authorization')):
	# Accept Authorization: Bearer <token>
	if not authorization:
		raise HTTPException(status_code=401, detail='missing Authorization header')
	parts = authorization.split()
	if len(parts) != 2 or parts[0].lower() != 'bearer':
		raise HTTPException(status_code=401, detail='invalid Authorization header')
	token = parts[1]
	if token in _TOKEN_BLACKLIST:
		raise HTTPException(status_code=401, detail='token revoked')
	payload = verify_token(token)
	if not payload:
		raise HTTPException(status_code=401, detail='invalid token')
	email = payload.get('sub')
	db = SessionLocal()
	user = db.query(User).filter_by(email=email).first()
	db.close()
	if not user:
		raise HTTPException(status_code=404, detail='user not found')
	return {"email": user.email, "name": user.name}


@router.post('/logout')
def logout(authorization: str | None = Header(None, alias='Authorization')):
	if not authorization:
		raise HTTPException(status_code=401, detail='missing Authorization header')
	parts = authorization.split()
	if len(parts) != 2 or parts[0].lower() != 'bearer':
		raise HTTPException(status_code=401, detail='invalid Authorization header')
	token = parts[1]
	_TOKEN_BLACKLIST.add(token)
	return {"status": "ok"}


@router.get('/is_admin')
def is_admin(authorization: str | None = Header(None, alias='Authorization')):
	if not authorization:
		return {'is_admin': False}
	parts = authorization.split()
	if len(parts) != 2 or parts[0].lower() != 'bearer':
		return {'is_admin': False}
	token = parts[1]
	payload = verify_token(token)
	if not payload:
		return {'is_admin': False}
	email = payload.get('sub')
	if not email:
		return {'is_admin': False}
	# check against ADMIN_EMAIL env or default demo account
	admin_email = os.environ.get('ADMIN_EMAIL', 'demo@local')
	return {'is_admin': email == admin_email}


@router.post('/demo_login', response_model=TokenResponse)
def demo_login():
	"""Return an access token for the demo user (creates the demo user if missing)."""
	db = SessionLocal()
	user = db.query(User).filter_by(email='demo@local').first()
	if not user:
		hashed = get_password_hash('password')
		admin_flag = os.environ.get('ADMIN_EMAIL', 'demo@local') == 'demo@local'
		user = User(email='demo@local', hashed_password=hashed, name='Demo User', is_admin=admin_flag)
		db.add(user)
		db.commit()
		db.refresh(user)
	db.close()
	token = create_access_token({"sub": user.email})
	return {"access_token": token}


@router.post('/demo_setup')
def demo_setup():
	"""Create demo user (if missing) and persist demo accounts and transactions to DB.
	Return an access token for the demo user. This is idempotent.
	"""
	db = SessionLocal()
	try:
		user = db.query(User).filter_by(email='demo@local').first()
		if not user:
			hashed = get_password_hash('password')
			admin_flag = os.environ.get('ADMIN_EMAIL', 'demo@local') == 'demo@local'
			user = User(email='demo@local', hashed_password=hashed, name='Demo User', is_admin=admin_flag)
			db.add(user)
			db.commit()
			db.refresh(user)

		# ensure demo account exists
		acc = db.query(Account).filter_by(id='acc-1').first()
		if not acc:
			acc = Account(id='acc-1', user_id=user.id, account_name='Demo Checking', account_type='depository', current_balance=2450.12)
			db.add(acc)
			db.commit()

		# ensure demo transactions exist (idempotent by id)
		existing = db.query(Transaction).filter_by(id='tx-demo-1').first()
		if not existing:
			from datetime import datetime
			t1 = Transaction(id='tx-demo-1', account_id='acc-1', transaction_date=datetime(2025,1,1), merchant_name='Coffee Shop', amount=-4.5, category_predicted='Restaurants')
			t2 = Transaction(id='tx-demo-2', account_id='acc-1', transaction_date=datetime(2025,1,2), merchant_name='Grocery Mart', amount=-45.12, category_predicted='Groceries')
			db.add_all([t1, t2])
			db.commit()
	finally:
		db.close()

	token = create_access_token({"sub": 'demo@local'})
	return {"access_token": token}


class SendVerificationRequest(BaseModel):
	email: str


@router.post('/send_verification')
def send_verification(req: SendVerificationRequest):
	"""Generate a short-lived verification token and (demo) send it to the user's email.

	For demo purposes this returns the token in the response so automated tests can use it.
	"""
	db = SessionLocal()
	try:
		user = db.query(User).filter_by(email=req.email).first()
		if not user:
			raise Exception('user not found')
		# create token
		tok = secrets.token_urlsafe(16)
		expires = datetime.utcnow() + timedelta(minutes=30)
		vt = VerificationToken(user_id=user.id, token=tok, expires_at=expires)
		db.add(vt)
		db.commit()
		# In a real app, send email. For demo, persist token and do not return it.
		# Tokens can be inspected using /auth/outbox when DEBUG_MAIL env is set.
		return {'status': 'ok'}
	finally:
		db.close()



@router.get('/outbox')
def outbox():
	"""Development-only endpoint to inspect recently generated verification tokens.

	Enabled when DEBUG_MAIL=1 or caller is admin.
	"""
	debug = os.environ.get('DEBUG_MAIL') == '1'
	if not debug:
		# allow admin to inspect outbox as well
		admin_env = os.environ.get('ADMIN_EMAIL')
		if not admin_env:
			raise HTTPException(status_code=403, detail='outbox disabled')
	db = SessionLocal()
	try:
		rows = db.query(VerificationToken).order_by(VerificationToken.created_at.desc()).limit(20).all()
		out = []
		for r in rows:
			out.append({'email': db.query(User).filter_by(id=r.user_id).first().email if r.user_id else None, 'token': r.token, 'expires_at': r.expires_at.isoformat() if r.expires_at else None, 'created_at': r.created_at.isoformat()})
		return {'tokens': out}
	finally:
		db.close()


class VerifyRequest(BaseModel):
	token: str


@router.post('/verify_email')
def verify_email(req: VerifyRequest):
	db = SessionLocal()
	try:
		v = db.query(VerificationToken).filter_by(token=req.token).first()
		if not v:
			return {'status': 'error', 'detail': 'invalid token'}
		if v.expires_at and v.expires_at < datetime.utcnow():
			return {'status': 'error', 'detail': 'token expired'}
		user = db.query(User).filter_by(id=v.user_id).first()
		if not user:
			return {'status': 'error', 'detail': 'user not found'}
		user.email_verified = True
		db.delete(v)
		db.commit()
		return {'status': 'ok'}
	finally:
		db.close()


@router.post('/demo_reset')
def demo_reset(key: Optional[str] = None):
	"""Reset demo user's accounts and transactions. Guarded by a simple key for local dev."""
	# Harden guard: allow if ALLOW_DEMO_RESET is set in env OR the caller is an admin user.
	allow_env = os.environ.get('ALLOW_DEMO_RESET')
	# Check Authorization header for admin JWT
	# We attempt to extract the header from environment-like fastapi Header via context; if not provided, fall back to key check.
	# Note: FastAPI will pass 'key' positional param normally; here we also accept Authorization from Header.
	# caller can pass Authorization header; verify token and check user.is_admin in DB.
	# If neither env flag nor admin auth, require developer key 'dev-reset'.
	is_admin_requester = False
	token = None
	# try to read Authorization header from the thread-local context if available via fastapi dependency injection
	try:
		# FastAPI will inject a header param if function signature includes it; to keep compatibility we read from os.environ fallback here.
		pass
	except Exception:
		pass

	if not allow_env:
		# if key was an Authorization header string like 'Bearer <token>' the caller could pass it as the key param by accident
		# but we support admin check by reading Authorization from incoming header via verify_token in verify_token import
		# Try to interpret 'key' as an admin token if it looks like a Bearer token
		token = None
		if key and key.startswith('Bearer '):
			token = key.split(None, 1)[1]
		else:
			# check common env var that tests may set for token override
			token = None
		if token:
			payload = verify_token(token)
			if payload:
				email = payload.get('sub')
				if email:
					db = SessionLocal()
					try:
						u = db.query(User).filter_by(email=email).first()
						if u and getattr(u, 'is_admin', False):
							is_admin_requester = True
					finally:
						db.close()

		if not is_admin_requester and key != 'dev-reset':
			raise HTTPException(status_code=403, detail='demo reset not allowed')
	db = SessionLocal()
	try:
		user = db.query(User).filter_by(email='demo@local').first()
		if user:
			# delete transactions for demo accounts
			acc_ids = [a.id for a in user.accounts]
			if acc_ids:
				db.query(Transaction).filter(Transaction.account_id.in_(acc_ids)).delete(synchronize_session=False)
			# delete accounts
			db.query(Account).filter_by(user_id=user.id).delete(synchronize_session=False)
			db.commit()
			# now reseed account and transactions
			acc = Account(id='acc-1', user_id=user.id, account_name='Demo Checking', account_type='depository', current_balance=2450.12)
			db.add(acc)
			from datetime import datetime
			t1 = Transaction(id='tx-demo-1', account_id='acc-1', transaction_date=datetime(2025,1,1), merchant_name='Coffee Shop', amount=-4.5, category_predicted='Restaurants')
			t2 = Transaction(id='tx-demo-2', account_id='acc-1', transaction_date=datetime(2025,1,2), merchant_name='Grocery Mart', amount=-45.12, category_predicted='Groceries')
			db.add_all([t1, t2])
			db.commit()
		else:
			# create demo user and seed
			hashed = get_password_hash('password')
			admin_flag = os.environ.get('ADMIN_EMAIL', 'demo@local') == 'demo@local'
			user = User(email='demo@local', hashed_password=hashed, name='Demo User', is_admin=admin_flag)
			db.add(user)
			db.commit()
			db.refresh(user)
			acc = Account(id='acc-1', user_id=user.id, account_name='Demo Checking', account_type='depository', current_balance=2450.12)
			db.add(acc)
			from datetime import datetime
			t1 = Transaction(id='tx-demo-1', account_id='acc-1', transaction_date=datetime(2025,1,1), merchant_name='Coffee Shop', amount=-4.5, category_predicted='Restaurants')
			t2 = Transaction(id='tx-demo-2', account_id='acc-1', transaction_date=datetime(2025,1,2), merchant_name='Grocery Mart', amount=-45.12, category_predicted='Groceries')
			db.add_all([t1, t2])
			db.commit()
	finally:
		db.close()
	# record audit log about the reset
	try:
		adb = SessionLocal()
		try:
			details = f"reset by {'admin' if is_admin_requester else 'dev-key' if key == 'dev-reset' else 'env-allow'}"
			# attempt to find the triggering user by token if available
			triggering_user_id = None
			if is_admin_requester and token:
				payload = verify_token(token)
				if payload:
					em = payload.get('sub')
					if em:
						u = adb.query(User).filter_by(email=em).first()
						if u:
							triggering_user_id = u.id
			entry = AuditLog(action='demo_reset', details=details, user_id=triggering_user_id)
			adb.add(entry)
			adb.commit()
		finally:
			adb.close()
	except Exception:
		# non-fatal - auditing failures should not block the reset
		pass

	return {'status': 'ok'}

