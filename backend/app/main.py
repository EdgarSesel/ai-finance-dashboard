from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .routers import auth, transactions, analytics
from .routers import admin as admin_router
from .routers import goals as goals_router
from fastapi import Request
from fastapi.responses import JSONResponse
import time
import os

# Simple in-memory rate limiter: { ip: [timestamps...] }
_RATE_WINDOW_SECS = int(os.environ.get('RATE_WINDOW_SECS', '60'))
_RATE_MAX = int(os.environ.get('RATE_MAX_PER_WINDOW', '120'))
_RATE_STORE = {}

app = FastAPI(title="AI Finance Backend (Demo)")


@app.middleware('http')
async def rate_limit_middleware(request: Request, call_next):
	# Extract client IP from headers or client host
	ip = request.headers.get('x-forwarded-for') or request.client.host
	now = time.time()
	arr = _RATE_STORE.get(ip, [])
	# keep only recent
	arr = [t for t in arr if now - t < _RATE_WINDOW_SECS]
	if len(arr) >= _RATE_MAX:
		return JSONResponse(status_code=429, content={'detail': 'rate limit exceeded'})
	arr.append(now)
	_RATE_STORE[ip] = arr
	response = await call_next(request)
	return response

app.add_middleware(
	CORSMiddleware,
	allow_origins=["*"],
	allow_credentials=True,
	allow_methods=["*"],
	allow_headers=["*"],
)

app.include_router(auth.router, prefix='/auth', tags=['auth'])
app.include_router(transactions.router, prefix='/transactions', tags=['transactions'])
app.include_router(analytics.router, prefix='/analytics', tags=['analytics'])
from .routers import ml as ml_router
app.include_router(ml_router.router, prefix='/ml', tags=['ml'])
app.include_router(admin_router.router)
app.include_router(goals_router.router, prefix='/goals', tags=['goals'])


@app.get('/')
def root():
	return {"message": "AI Finance Backend (Demo)"}


# initialize local DB and demo data
from .db import init_db
import os
# allow tests to skip seeding/demo data by setting SKIP_DB_SEED=1 in the environment
if os.environ.get('SKIP_DB_SEED') != '1':
	init_db()

# start background retrainer (periodic)
def _start_retrain_loop():
	import threading, time, os
	interval = int(os.environ.get('RETRAIN_INTERVAL_SECS', '300'))
	from .routers.ml import retrain

	def loop():
		while True:
			try:
				retrain()
			except Exception:
				pass
			time.sleep(interval)

	t = threading.Thread(target=loop, daemon=True)
	t.start()

_start_retrain_loop()
