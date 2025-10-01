from fastapi import APIRouter, Query, Header
from typing import Optional
from ..routers import auth as auth_router
from ..db import SessionLocal, Transaction
from ..routers import auth as auth_router

# simple in-memory model holder for fast categorize calls
class ModelManager:
	_model = None
	_meta = None

	@classmethod
	def load_model(cls, path=None):
		import os, joblib, json
		mdir = os.path.join(os.path.dirname(__file__), '..', 'models')
		p = path or os.path.join(mdir, 'categorizer.joblib')
		if os.path.exists(p):
			try:
				cls._model = joblib.load(p)
			except Exception:
				cls._model = None
		# try to load manifest
		try:
			mf = os.path.join(mdir, 'manifest.json')
			if os.path.exists(mf):
				with open(mf, 'r', encoding='utf-8') as f:
					cls._meta = json.load(f)
		except Exception:
			cls._meta = None

	@classmethod
	def predict(cls, names):
		if not cls._model:
			cls.load_model()
		if not cls._model:
			return []
		return cls._model.predict(names)

	@classmethod
	def predict_proba(cls, names):
		if not cls._model:
			cls.load_model()
		if not cls._model:
			return []
		# some sklearn pipelines expose predict_proba on the final estimator
		try:
			return cls._model.predict_proba(names)
		except Exception:
			# try to access the final estimator
			try:
				return cls._model.steps[-1][1].predict_proba(names)
			except Exception:
				return []

	@classmethod
	def manifest(cls):
		if cls._meta is None:
			cls.load_model()
		return cls._meta

from pydantic import BaseModel
from ..security import verify_token
from ..db import User, Feedback
from ..db import Transaction, Account
from ..routers import auth as auth_router
from datetime import datetime
import uuid





class FeedbackPayload(BaseModel):
	transaction_id: str
	category: str
	merchant_name: Optional[str] = None
	merchant_description: Optional[str] = None
	amount: Optional[float] = None

router = APIRouter()


@router.get('/')
def list_transactions(category: Optional[str] = Query(None)):
	"""Return transactions from DB, optionally filtered by category (manual or predicted)."""
	db = SessionLocal()
	try:
		q = db.query(Transaction)
		if category:
			q = q.filter((Transaction.category_manual == category) | (Transaction.category_predicted == category))
		txs = q.all()
		out = []
		for t in txs:
			out.append({
				'id': t.id,
				'date': t.transaction_date.isoformat() if t.transaction_date else None,
				'merchant_name': t.merchant_name,
				'amount': t.amount,
				'category_manual': t.category_manual,
				'category_predicted': t.category_predicted
			})
		return out
	finally:
		db.close()


@router.get('/accounts')
def accounts(access_token: Optional[str] = Query(None)):
	"""Return accounts for a linked access_token when provided; otherwise return demo accounts."""
	if access_token:
		try:
			return auth_router._ITEMS.get(access_token, {}).get('accounts', [])
		except Exception:
			return []
	return [
		{"id": "acc-1", "account_name": "Demo Checking", "account_type": "depository", "current_balance": 2450.12},
	]


@router.post('/categorize')
def categorize(payload: dict):
	"""Categorize merchant names using an in-memory cached model."""
	names = payload.get('merchant_names') or []
	preds = ModelManager.predict(names)
	if not preds:
		return {"error": "model not found or not loaded, run training script (app/ml/train_categorizer.py)"}
	proba = ModelManager.predict_proba(names)
	out = {"predictions": list(preds)}
	# include manifest/meta info when available so clients can show model version
	try:
		meta = ModelManager.manifest()
		if meta:
			# normalize manifest: trainer writes a list of entries; convert to dict with versions and current_version
			if isinstance(meta, list):
				versions = meta
				current = versions[-1].get('version') if len(versions) > 0 and isinstance(versions[-1], dict) else None
				out['manifest'] = {'versions': versions, 'current_version': current}
			elif isinstance(meta, dict):
				out['manifest'] = meta
			else:
				out['manifest'] = {'versions': [], 'current_version': None}
	except Exception:
		pass
	if proba:
		# attempt to map probabilities to predicted labels
		try:
			confidences = []
			for i, row in enumerate(proba):
				# find index of predicted class for this sample
				pred = preds[i]
				# classifier classes_
				classes = list(ModelManager._model.classes_)
				if pred in classes:
					idx = classes.index(pred)
					confidences.append(float(row[idx]))
				else:
					confidences.append(float(max(row)))
			out['confidences'] = confidences
		except Exception:
			out['confidences'] = []
	return out


@router.post('/feedback')
def feedback(payload: FeedbackPayload, authorization: str = Header(None)):
	"""Store a manual category correction for a transaction.

	If Authorization header with a valid token is provided, record the user_id on the feedback.
	"""
	db = SessionLocal()
	try:
		user_id = None
		if authorization:
			parts = authorization.split()
			if len(parts) == 2 and parts[0].lower() == 'bearer':
				token = parts[1]
				payload_token = verify_token(token)
				if payload_token:
					email = payload_token.get('sub')
					if email:
						u = db.query(User).filter_by(email=email).first()
						if u:
							user_id = u.id

		tx = db.query(Transaction).filter_by(id=payload.transaction_id).first()
		if not tx:
			# create a minimal transaction record if missing (demo)
			tx = Transaction(id=payload.transaction_id, merchant_name=payload.merchant_name or 'unknown', amount=payload.amount or 0.0)
			db.add(tx)
		else:
			# update amount if provided
			if payload.amount is not None:
				tx.amount = payload.amount
		tx.category_manual = payload.category
		db.add(tx)

		# persist a Feedback row with extra fields and optional user_id
		fb = Feedback(
			transaction_id=payload.transaction_id,
			category=payload.category,
			merchant_name=payload.merchant_name,
			merchant_description=payload.merchant_description,
			amount=payload.amount,
			user_id=user_id,
		)
		db.add(fb)
		db.commit()
		return {"status": "ok"}
	except Exception as e:
		db.rollback()
		return {"status": "error", "detail": str(e)}
	finally:
		db.close()


@router.post('/import')
def import_transactions(payload: dict, authorization: str = Header(None)):
	"""Import transactions (CSV-parsed rows) and persist to DB.

	Payload shape: { transactions: [ { date, merchant_name, amount, account_id? } ], access_token?: string }
	If Authorization header with valid JWT is provided, transactions are stored under that user.
	If access_token is provided (from link/exchange flow) we will associate to demo user and create accounts as needed.
	"""
	txs = payload.get('transactions') or []
	access_token = payload.get('access_token')
	db = SessionLocal()
	try:
		user = None
		# try auth header
		if authorization:
			parts = authorization.split()
			if len(parts) == 2 and parts[0].lower() == 'bearer':
				token = parts[1]
				p = verify_token(token)
				if p:
					em = p.get('sub')
					if em:
						user = db.query(User).filter_by(email=em).first()

		# fallback: if access_token is provided, map to demo user
		if user is None and access_token:
			demo = db.query(User).filter_by(email='demo@local').first()
			if not demo:
				try:
					from ..security import get_password_hash
					hashed = get_password_hash('password')
				except Exception:
					hashed = 'x'
				demo = User(email='demo@local', hashed_password=hashed, name='Demo User', is_admin=False)
				db.add(demo)
				db.commit()
				db.refresh(demo)
			user = demo

		if user is None:
			# require auth or access_token mapping
			return { 'status': 'error', 'detail': 'authorization required to persist imports' }

		results = []
		inserted = []
		# try to import dateutil parser for flexible date parsing
		try:
			from dateutil import parser as _date_parser
		except Exception:
			_date_parser = None

		for idx, r in enumerate(txs):
			merchant = r.get('merchant_name')
			amt = r.get('amount')
			# validate
			if not merchant or str(merchant).strip() == '':
				results.append({'row': idx, 'status': 'error', 'message': 'merchant_name is required'})
				continue
			try:
				amt_val = float(amt)
			except Exception:
				results.append({'row': idx, 'status': 'error', 'message': 'amount must be a number'})
				continue

			# parse date using dateutil if available, else try iso/ymd
			dt = None
			raw_date = r.get('date')
			if raw_date:
				if _date_parser:
					try:
						dt = _date_parser.parse(raw_date)
					except Exception:
						dt = None
				else:
					try:
						dt = datetime.fromisoformat(raw_date)
					except Exception:
						try:
							dt = datetime.strptime(raw_date, '%Y-%m-%d')
						except Exception:
							dt = None

			acc_id = r.get('account_id') or 'acc-1'
			acc = db.query(Account).filter_by(id=acc_id).first()
			if not acc:
				acc = Account(id=acc_id, user_id=user.id, account_name='Imported Account', account_type='import', current_balance=0.0)
				db.add(acc)
				db.commit()

			txid = r.get('id') or f"imp-{uuid.uuid4().hex[:8]}"
			try:
				tx = Transaction(id=txid, account_id=acc.id, transaction_date=dt, merchant_name=merchant, amount=float(amt_val))
				db.add(tx)
				db.commit()
				results.append({'row': idx, 'status': 'ok', 'id': txid})
				inserted.append(txid)
			except Exception as e:
				db.rollback()
				results.append({'row': idx, 'status': 'error', 'message': str(e)})

		return { 'status': 'ok', 'inserted': inserted, 'results': results }
	except Exception as e:
		db.rollback()
		return { 'status': 'error', 'detail': str(e) }
	finally:
		db.close()

