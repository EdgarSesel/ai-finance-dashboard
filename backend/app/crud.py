from .db import SessionLocal, Goal, Transaction, User
from datetime import datetime
import json


def create_goal(user_email: str, name: str, target_amount: float, end_date: datetime | None = None, description: str | None = None):
	db = SessionLocal()
	try:
		user = db.query(User).filter_by(email=user_email).first()
		if not user:
			raise Exception('user not found')
		g = Goal(user_id=user.id, name=name, target_amount=target_amount, end_date=end_date, description=description)
		db.add(g)
		db.commit()
		db.refresh(g)
		return g
	finally:
		db.close()


def list_goals(user_email: str):
	db = SessionLocal()
	try:
		user = db.query(User).filter_by(email=user_email).first()
		if not user:
			return []
		rows = db.query(Goal).filter_by(user_id=user.id).all()
		return rows
	finally:
		db.close()


def get_goal(user_email: str, goal_id: int):
	db = SessionLocal()
	try:
		user = db.query(User).filter_by(email=user_email).first()
		if not user:
			return None
		return db.query(Goal).filter_by(user_id=user.id, id=goal_id).first()
	finally:
		db.close()


def update_goal(user_email: str, goal_id: int, **updates):
	db = SessionLocal()
	try:
		user = db.query(User).filter_by(email=user_email).first()
		if not user:
			raise Exception('user not found')
		g = db.query(Goal).filter_by(user_id=user.id, id=goal_id).first()
		if not g:
			raise Exception('goal not found')
		for k, v in updates.items():
			if hasattr(g, k):
				setattr(g, k, v)
		g.last_updated = datetime.utcnow()
		db.add(g)
		db.commit()
		db.refresh(g)
		return g
	finally:
		db.close()


def delete_goal(user_email: str, goal_id: int):
	db = SessionLocal()
	try:
		user = db.query(User).filter_by(email=user_email).first()
		if not user:
			raise Exception('user not found')
		g = db.query(Goal).filter_by(user_id=user.id, id=goal_id).first()
		if not g:
			raise Exception('goal not found')
		db.delete(g)
		db.commit()
		return True
	finally:
		db.close()


def generate_plan_for_goal(user_email: str, goal_id: int):
	"""Generate a simple, rule-based plan for the given goal.

	- Compute months remaining and required monthly saving.
	- Analyze user's recent transactions to find top spending categories and suggest cuts.
	- Return a dict with 'monthly_required', 'suggestions', and 'progress'.
	"""
	db = SessionLocal()
	try:
		user = db.query(User).filter_by(email=user_email).first()
		if not user:
			raise Exception('user not found')
		g = db.query(Goal).filter_by(user_id=user.id, id=goal_id).first()
		if not g:
			raise Exception('goal not found')

		# basic progress
		saved = g.saved_amount or 0.0
		remaining = max(0.0, (g.target_amount or 0.0) - saved)

		# months remaining (if end_date provided)
		months = None
		if g.end_date:
			# handle naive vs aware datetimes safely by normalizing to UTC
			from datetime import datetime, timedelta, timezone
			now = datetime.now(timezone.utc)
			end_dt = g.end_date
			# if end_dt has no tzinfo, assume UTC; otherwise convert to UTC
			if getattr(end_dt, 'tzinfo', None) is None:
				end_dt = end_dt.replace(tzinfo=timezone.utc)
			else:
				end_dt = end_dt.astimezone(timezone.utc)
			delta = end_dt - now
			months = max(1, int(delta.days / 30) if delta.days > 0 else 1)

		monthly_required = remaining / months if months else remaining

		# analyze transactions: pick last 90 days and sum by category_predicted/category_manual
		from datetime import datetime, timedelta, timezone
		cutoff = datetime.now(timezone.utc) - timedelta(days=90)
		txs = db.query(Transaction).filter(Transaction.transaction_date != None).filter(Transaction.transaction_date >= cutoff).all()
		# accumulate spending per category (negative amounts are spending)
		cat_sums = {}
		for t in txs:
			cat = t.category_manual or t.category_predicted or 'Uncategorized'
			amt = float(t.amount or 0.0)
			# consider only spending (negative amounts)
			if amt >= 0:
				continue
			cat_sums[cat] = cat_sums.get(cat, 0.0) + abs(amt)

		# sort by spending descending
		sorted_cats = sorted(cat_sums.items(), key=lambda x: x[1], reverse=True)
		suggestions = []
		# suggest cutting % of top categories to meet monthly_required
		remaining_needed = monthly_required
		for cat, amt in sorted_cats[:5]:
			# propose a 10-30% cut proportional to category size
			cut_pct = 0.15
			suggested_cut = amt * cut_pct
			suggestions.append({'category': cat, 'current_monthly_spend': amt, 'suggested_cut_amount': round(suggested_cut, 2), 'suggested_cut_pct': int(cut_pct * 100)})

		plan = {
			'goal_id': g.id,
			'goal_name': g.name,
			'target_amount': g.target_amount,
			'saved_amount': g.saved_amount,
			'remaining': round(remaining, 2),
			'months_remaining': months,
			'monthly_required': round(monthly_required, 2) if monthly_required is not None else None,
			'suggestions': suggestions,
			'updated_at': datetime.utcnow().isoformat()
		}

		# persist suggestions as JSON on the goal for later reference
		try:
			g.suggestions = json.dumps(suggestions)
			db.add(g)
			db.commit()
		except Exception:
			db.rollback()

		return plan
	finally:
		db.close()


def contribute_to_goal(user_email: str, goal_id: int, amount: float):
	"""Record a contribution toward a goal and adjust saved_amount. Recompute simple monthly_saving suggestion."""
	db = SessionLocal()
	try:
		user = db.query(User).filter_by(email=user_email).first()
		if not user:
			raise Exception('user not found')
		g = db.query(Goal).filter_by(user_id=user.id, id=goal_id).first()
		if not g:
			raise Exception('goal not found')
		g.saved_amount = (g.saved_amount or 0.0) + float(amount)
		# recompute plan and persist a simple monthly_saving suggestion
		try:
			plan = generate_plan_for_goal(user_email, goal_id)
			# set a monthly_saving hint equal to computed monthly_required
			ms = plan.get('monthly_required')
			if ms is not None:
				g.monthly_saving = float(ms)
		except Exception:
			pass
		db.add(g)
		db.commit()
		db.refresh(g)
		return g
	finally:
		db.close()

