from fastapi import APIRouter
from ..routers import auth as auth_router
from ..db import SessionLocal, Transaction
from datetime import datetime, timedelta
from collections import Counter, defaultdict

router = APIRouter()


@router.get('/kpis')
def kpis():
	# Net worth: sum of balances from demo accounts/in-memory store
	accounts = []
	for k, v in auth_router._ITEMS.items():
		if isinstance(v, dict) and 'accounts' in v:
			accounts.extend(v['accounts'])
	if not accounts:
		# fallback demo account
		accounts = [{'current_balance': 2450.12}]

	net_worth = sum(a.get('current_balance', 0) for a in accounts)

	# Monthly cash flow: sum of transactions in last 30 days from DB
	db = SessionLocal()
	try:
		cutoff = datetime.utcnow() - timedelta(days=30)
		txs = db.query(Transaction).filter(Transaction.transaction_date != None).all()
		monthly = sum((t.amount or 0) for t in txs if t.transaction_date and t.transaction_date >= cutoff)

		# Top spending category: use manual category if present else predicted
		cats = [t.category_manual or t.category_predicted for t in txs if (t.amount or 0) < 0 and (t.category_manual or t.category_predicted)]
		top = Counter(cats).most_common(1)
		top_cat = top[0][0] if top else None
	finally:
		db.close()

	return {"net_worth": net_worth, "monthly_cash_flow": monthly, "top_category": top_cat}


@router.get('/spend_by_category')
def spend_by_category():
	db = SessionLocal()
	try:
		rows = db.query(Transaction).all()
		agg = defaultdict(float)
		for t in rows:
			cat = t.category_manual or t.category_predicted or 'Uncategorized'
			agg[cat] += (t.amount or 0) * -1 if (t.amount or 0) < 0 else 0
		out = [{'category': k, 'amount': v} for k, v in agg.items()]
		# sort descending by amount
		out.sort(key=lambda x: x['amount'], reverse=True)
		return out
	finally:
		db.close()


@router.get('/predictive_cashflow')
def predictive_cashflow(days: int = 30, lookback_days: int = 90):
	"""
	Simple predictive cash flow: use recent daily averages and day-of-week seasonality
	to forecast the net cash flow for the next `days` days. Returns total forecast and
	per-day estimates. This is intentionally lightweight and not a full ML model.
	"""
	db = SessionLocal()
	try:
		now = datetime.utcnow()
		cutoff = now - timedelta(days=lookback_days)
		rows = db.query(Transaction).filter(Transaction.transaction_date != None).all()

		# build daily sums for lookback window
		daily = defaultdict(float)
		for t in rows:
			if not t.transaction_date:
				continue
			if t.transaction_date < cutoff:
				continue
			d = t.transaction_date.date()
			daily[d] += (t.amount or 0)

		if not daily:
			# nothing to base a forecast on
			return {"days": days, "total_forecast": 0.0, "daily_estimates": []}

		# prepare ordered list of daily totals
		ordered_days = sorted(daily.items())  # list of (date, amount)
		amounts = [amt for _, amt in ordered_days]

		# EWMA smoothing (gives more weight to recent days)
		alpha = 0.3
		ewma = []
		s = None
		for x in amounts:
			if s is None:
				s = x
			else:
				s = alpha * x + (1 - alpha) * s
			ewma.append(s)

		overall_ewma = ewma[-1] if ewma else 0.0

		# day-of-week EWMA: compute EWMA per weekday to capture seasonality
		dow_ewma = {d: None for d in range(7)}
		dow_values = defaultdict(list)
		for (d_date, amt) in ordered_days:
			dow_values[d_date.weekday()].append(amt)
		for dow in range(7):
			vals = dow_values.get(dow, [])
			if not vals:
				dow_ewma[dow] = None
				continue
			s = None
			for x in vals:
				if s is None:
					s = x
				else:
					s = alpha * x + (1 - alpha) * s
			dow_ewma[dow] = s

		# compute a simple trend (slope) using last N points linear fit (least squares)
		try:
			n = len(amounts)
			if n >= 2:
				xs = list(range(n))
				ys = amounts
				x_mean = sum(xs) / n
				y_mean = sum(ys) / n
				num = sum((xs[i] - x_mean) * (ys[i] - y_mean) for i in range(n))
				den = sum((xs[i] - x_mean) ** 2 for i in range(n))
				slope = (num / den) if den else 0.0
			else:
				slope = 0.0
		except Exception:
			slope = 0.0

		# forecast: use dow_ewma when available, else overall_ewma, and add trend scaled per day
		estimates = []
		for i in range(1, days + 1):
			future = (now + timedelta(days=i)).date()
			dow = future.weekday()
			base = dow_ewma.get(dow)
			if base is None:
				base = overall_ewma
			# apply linear trend: project slope forward (slope is amount change per day in lookback index units)
			trend_adj = slope * (i)
			est = base + trend_adj
			estimates.append({"date": future.isoformat(), "estimate": round(est, 2)})

		total_forecast = round(sum(e['estimate'] for e in estimates), 2)
		return {"days": days, "total_forecast": total_forecast, "daily_estimates": estimates}
	finally:
		db.close()

