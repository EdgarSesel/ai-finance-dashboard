from sqlalchemy import create_engine, Column, Integer, String, Float, DateTime, ForeignKey, Boolean, text
from sqlalchemy.orm import declarative_base, sessionmaker, relationship
from datetime import datetime, timezone
from .security import get_password_hash
import os

DATABASE_URL = os.environ.get('DATABASE_URL', 'sqlite:///./dev.db')

engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False} if DATABASE_URL.startswith('sqlite') else {})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class User(Base):
	__tablename__ = 'users'
	id = Column(Integer, primary_key=True, index=True)
	email = Column(String, unique=True, index=True)
	hashed_password = Column(String)
	name = Column(String)
	is_admin = Column(Boolean, default=False)
	email_verified = Column(Boolean, default=False)
	created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
	accounts = relationship('Account', back_populates='user')


class Account(Base):
	__tablename__ = 'accounts'
	id = Column(String, primary_key=True, index=True)
	user_id = Column(Integer, ForeignKey('users.id'))
	account_name = Column(String)
	account_type = Column(String)
	current_balance = Column(Float)
	user = relationship('User', back_populates='accounts')


class Transaction(Base):
	__tablename__ = 'transactions'
	id = Column(String, primary_key=True, index=True)
	account_id = Column(String, ForeignKey('accounts.id'))
	transaction_date = Column(DateTime)
	merchant_name = Column(String)
	amount = Column(Float)
	category_manual = Column(String, nullable=True)
	category_predicted = Column(String, nullable=True)


class Feedback(Base):
	__tablename__ = 'feedback'
	id = Column(Integer, primary_key=True, index=True)
	transaction_id = Column(String, index=True)
	category = Column(String)
	merchant_name = Column(String, nullable=True)
	merchant_description = Column(String, nullable=True)
	amount = Column(Float, nullable=True)
	user_id = Column(Integer, ForeignKey('users.id'), nullable=True)
	created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class Consent(Base):
	__tablename__ = 'consents'
	id = Column(Integer, primary_key=True, index=True)
	user_id = Column(Integer, ForeignKey('users.id'))
	consent_text = Column(String)
	created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class VerificationToken(Base):
	__tablename__ = 'verification_tokens'
	id = Column(Integer, primary_key=True, index=True)
	user_id = Column(Integer, ForeignKey('users.id'))
	token = Column(String, index=True, unique=True)
	expires_at = Column(DateTime)
	created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class AuditLog(Base):
	__tablename__ = 'audit_logs'
	id = Column(Integer, primary_key=True, index=True)
	action = Column(String)
	details = Column(String, nullable=True)
	user_id = Column(Integer, ForeignKey('users.id'), nullable=True)
	created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class Goal(Base):
	__tablename__ = 'goals'
	id = Column(Integer, primary_key=True, index=True)
	user_id = Column(Integer, ForeignKey('users.id'), index=True)
	name = Column(String)
	description = Column(String, nullable=True)
	target_amount = Column(Float)
	saved_amount = Column(Float, default=0.0)
	start_date = Column(DateTime, default=lambda: datetime.now(timezone.utc))
	end_date = Column(DateTime, nullable=True)
	monthly_saving = Column(Float, default=0.0)
	status = Column(String, default='active')
	# store planner suggestions (JSON encoded string) for simple persistence
	suggestions = Column(String, nullable=True)
	created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
	last_updated = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))


def init_db(seed_demo: bool = True):
	Base.metadata.create_all(bind=engine)
	if seed_demo:
		# Use a transactional connection to alter schema (so DDL is applied before any ORM-generated SQL runs)
		try:
			with engine.begin() as conn:
				if DATABASE_URL.startswith('sqlite'):
					res = conn.execute(text("PRAGMA table_info('users')")).fetchall()
					cols = [r[1] for r in res]
					if 'is_admin' not in cols:
						conn.execute(text("ALTER TABLE users ADD COLUMN is_admin BOOLEAN DEFAULT 0"))
					# add email_verified column when missing
					if 'email_verified' not in cols:
						conn.execute(text("ALTER TABLE users ADD COLUMN email_verified BOOLEAN DEFAULT 0"))
				else:
					# generic alter for other DBs - best effort
					try:
						conn.execute(text('ALTER TABLE users ADD COLUMN is_admin BOOLEAN'))
					except Exception:
						pass
		except Exception:
			# ignore errors when altering schema; continue to ORM
			pass

		# Now check for demo user using raw SQL to avoid ORM selecting columns that might still be mismatched
		db = SessionLocal()
		try:
			with engine.connect() as conn:
				r = conn.execute(text('SELECT id FROM users WHERE email = :email'), {'email': 'demo@local'}).fetchone()
				user_exists = bool(r)
			if not user_exists:
				hashed = get_password_hash('password')
				# set demo user as admin when seeding for convenience
				admin_flag = os.environ.get('ADMIN_EMAIL', 'demo@local') == 'demo@local'
				u = User(email='demo@local', hashed_password=hashed, name='Demo User', is_admin=admin_flag)
				db.add(u)
				db.commit()
				# add demo account
				acc = Account(id='acc-1', user_id=u.id, account_name='Demo Checking', account_type='depository', current_balance=2450.12)
				db.add(acc)
				db.commit()
		finally:
			db.close()
