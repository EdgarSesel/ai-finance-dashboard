from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel
from typing import Optional
from ..crud import create_goal, list_goals, get_goal, update_goal, delete_goal, generate_plan_for_goal
from ..security import verify_token

router = APIRouter()


class GoalCreate(BaseModel):
    name: str
    target_amount: float
    end_date: Optional[str] = None
    description: Optional[str] = None


class GoalUpdate(BaseModel):
    name: Optional[str] = None
    target_amount: Optional[float] = None
    saved_amount: Optional[float] = None
    end_date: Optional[str] = None
    description: Optional[str] = None
    status: Optional[str] = None


def _email_from_auth(authorization: str | None):
    if not authorization:
        return None
    parts = authorization.split()
    if len(parts) != 2 or parts[0].lower() != 'bearer':
        return None
    token = parts[1]
    payload = verify_token(token)
    if not payload:
        return None
    return payload.get('sub')


@router.post('/')
def create_goal_endpoint(payload: GoalCreate, authorization: str | None = Header(None, alias='Authorization')):
    email = _email_from_auth(authorization)
    if not email:
        raise HTTPException(status_code=401, detail='missing or invalid Authorization')
    end_date = None
    if payload.end_date:
        try:
            from dateutil import parser
            end_date = parser.parse(payload.end_date)
        except Exception:
            end_date = None
    g = create_goal(email, payload.name, payload.target_amount, end_date=end_date, description=payload.description)
    return {'status': 'ok', 'goal_id': g.id}


@router.get('/')
def list_goals_endpoint(authorization: str | None = Header(None, alias='Authorization')):
    email = _email_from_auth(authorization)
    if not email:
        raise HTTPException(status_code=401, detail='missing or invalid Authorization')
    rows = list_goals(email)
    out = []
    for r in rows:
        out.append({'id': r.id, 'name': r.name, 'target_amount': r.target_amount, 'saved_amount': r.saved_amount, 'status': r.status, 'created_at': r.created_at.isoformat() if r.created_at else None})
    return out


@router.get('/{goal_id}')
def get_goal_endpoint(goal_id: int, authorization: str | None = Header(None, alias='Authorization')):
    email = _email_from_auth(authorization)
    if not email:
        raise HTTPException(status_code=401, detail='missing or invalid Authorization')
    g = get_goal(email, goal_id)
    if not g:
        raise HTTPException(status_code=404, detail='goal not found')
    return {'id': g.id, 'name': g.name, 'target_amount': g.target_amount, 'saved_amount': g.saved_amount, 'status': g.status, 'suggestions': g.suggestions}


@router.post('/{goal_id}')
def update_goal_endpoint(goal_id: int, payload: GoalUpdate, authorization: str | None = Header(None, alias='Authorization')):
    email = _email_from_auth(authorization)
    if not email:
        raise HTTPException(status_code=401, detail='missing or invalid Authorization')
    updates = {k: v for k, v in payload.dict().items() if v is not None}
    try:
        g = update_goal(email, goal_id, **updates)
        return {'status': 'ok', 'goal_id': g.id}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.delete('/{goal_id}')
def delete_goal_endpoint(goal_id: int, authorization: str | None = Header(None, alias='Authorization')):
    email = _email_from_auth(authorization)
    if not email:
        raise HTTPException(status_code=401, detail='missing or invalid Authorization')
    try:
        delete_goal(email, goal_id)
        return {'status': 'ok'}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


@router.get('/{goal_id}/plan')
def plan_goal_endpoint(goal_id: int, authorization: str | None = Header(None, alias='Authorization')):
    email = _email_from_auth(authorization)
    if not email:
        raise HTTPException(status_code=401, detail='missing or invalid Authorization')
    try:
        plan = generate_plan_for_goal(email, goal_id)
        return plan
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))


class ContributePayload(BaseModel):
    amount: float


@router.post('/{goal_id}/contribute')
def contribute_endpoint(goal_id: int, payload: ContributePayload, authorization: str | None = Header(None, alias='Authorization')):
    email = _email_from_auth(authorization)
    if not email:
        raise HTTPException(status_code=401, detail='missing or invalid Authorization')
    try:
        from ..crud import contribute_to_goal
        g = contribute_to_goal(email, goal_id, payload.amount)
        return {'status': 'ok', 'goal_id': g.id, 'saved_amount': g.saved_amount, 'monthly_saving_suggestion': g.monthly_saving}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
