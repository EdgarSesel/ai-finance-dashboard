from fastapi import APIRouter
from ..db import SessionLocal, Transaction, Feedback
import pandas as pd
import os
import tempfile
# Try to import the optional trainer lazily later; sklearn/joblib are optional for runtime.
try:
    from ..ml.train_categorizer import train  # type: ignore
    _ML_AVAILABLE = True
except Exception:
    train = None
    _ML_AVAILABLE = False
from .transactions import ModelManager
from fastapi.responses import FileResponse
from fastapi import HTTPException
import json
import os
from urllib.parse import urljoin
from ..security import verify_token
from fastapi import Header
import shutil

router = APIRouter()


@router.post('/retrain')
def retrain():
    """Retrain the categorizer model using sample CSV plus user feedback."""
    db = SessionLocal()
    try:
        # load sample CSV
        sample = os.path.join(os.path.dirname(__file__), '..', 'ml', 'sample_transactions.csv')
        df_sample = pd.read_csv(sample) if os.path.exists(sample) else pd.DataFrame(columns=['merchant_name', 'category'])

        # load feedback: try to join feedback to merchant_name where possible
        feedback_rows = db.query(Feedback).all()
        feedback_df = pd.DataFrame([{'merchant_name': (f.merchant_name or 'unknown'), 'category': f.category} for f in feedback_rows]) if feedback_rows else pd.DataFrame(columns=['merchant_name', 'category'])

        combined = pd.concat([df_sample, feedback_df], ignore_index=True)
        # write to temp csv and call existing trainer
        with tempfile.NamedTemporaryFile(mode='w', delete=False, suffix='.csv') as tf:
            combined.to_csv(tf.name, index=False)
            csv_path = tf.name
        if not _ML_AVAILABLE or train is None:
            raise Exception('ML training dependencies not installed. To enable retrain, install extras: pip install -r requirements.txt (or pip install scikit-learn joblib)')
        train(csv_path)
        # reload in-memory model so categorize uses latest model without restart
        try:
            ModelManager.load_model()
        except Exception:
            pass
        os.unlink(csv_path)
        return {'status': 'ok', 'rows': len(combined)}
    except Exception as e:
        return {'status': 'error', 'detail': str(e)}
    finally:
        db.close()


@router.get('/status')
def status():
    model_path = os.path.join(os.path.dirname(__file__), '..', 'models', 'categorizer.joblib')
    manifest = None
    try:
        manifest = os.path.join(os.path.dirname(__file__), '..', 'models', 'manifest.json')
        if os.path.exists(manifest):
            with open(manifest, 'r', encoding='utf-8') as f:
                mf = json.load(f)
            # manifest may be a dict with versions/current_version/last_trained or a list
            if isinstance(mf, dict):
                current = mf.get('current_version')
                last_trained = mf.get('last_trained')
            elif isinstance(mf, list) and len(mf) > 0:
                current = mf[-1].get('version') or mf[-1].get('file')
                last_trained = mf[-1].get('created_at')
            else:
                current = None
                last_trained = None
        else:
            current = None
            last_trained = None
    except Exception:
        current = None
    return {'model_exists': os.path.exists(model_path), 'model_path': model_path, 'current_version': current, 'last_trained': last_trained, 'in_memory_meta': ModelManager._meta}


@router.get('/validate')
def validate():
    """Run a quick sanity-check of the active in-memory model using a few sample merchant names.

    Returns model existence, whether it's loaded, and predictions for a small sample set.
    """
    sample_names = ["Coffee Shop", "Whole Foods", "Uber", "Salary Deposit"]
    try:
        preds = ModelManager.predict(sample_names)
        if not preds:
            return {'ok': False, 'error': 'model not loaded', 'model_exists': os.path.exists(os.path.join(os.path.dirname(__file__), '..', 'models', 'categorizer.joblib'))}
        return {'ok': True, 'predictions': dict(zip(sample_names, list(preds)))}
    except Exception as e:
        return {'ok': False, 'error': str(e)}


@router.get('/manifest')
def manifest():
    """Return the model manifest.json content (list of version entries)."""
    mdir = os.path.join(os.path.dirname(__file__), '..', 'models')
    mf = os.path.join(mdir, 'manifest.json')
    try:
        if os.path.exists(mf):
            with open(mf, 'r', encoding='utf-8') as f:
                data = json.load(f)
            # normalize to object with versions/current_version
            if isinstance(data, list):
                versions = data
                current = versions[-1].get('version') if versions else None
                return {'versions': versions, 'current_version': current}
            return data
        return {'versions': [], 'current_version': None}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get('/models/{fname}')
def download_model(fname: str):
    """Serve a model file from the models directory. Prevent path traversal."""
    mdir = os.path.join(os.path.dirname(__file__), '..', 'models')
    # basic validation
    if '..' in fname or fname.startswith('/') or fname.startswith('\\'):
        raise HTTPException(status_code=400, detail='invalid filename')
    fpath = os.path.join(mdir, fname)
    if not os.path.exists(fpath):
        raise HTTPException(status_code=404, detail='file not found')
    # serve as attachment
    return FileResponse(fpath, media_type='application/octet-stream', filename=fname)


@router.get('/artifacts')
def artifacts():
    """Return download URLs for manifest entries. If environment variable MODEL_ARTIFACT_BASE_URL is set,
    use it as the base URL for artifact downloads (e.g., an S3 or CDN URL). Otherwise, fall back to local /ml/models/{file} endpoints."""
    mdir = os.path.join(os.path.dirname(__file__), '..', 'models')
    mf = os.path.join(mdir, 'manifest.json')
    base = os.environ.get('MODEL_ARTIFACT_BASE_URL')
    try:
        if os.path.exists(mf):
            with open(mf, 'r', encoding='utf-8') as f:
                data = json.load(f)
        else:
            data = []
    except Exception:
        data = []

    # data expected as list of entries
    out = []
    for e in (data or []):
        fname = e.get('version') or e.get('file') or e.get('version_name')
        if not fname:
            continue
        if base:
            # ensure proper join
            url = urljoin(base.rstrip('/') + '/', fname)
        else:
            url = '/ml/models/' + fname
        out.append({**e, 'download_url': url})
    return {'artifacts': out}



@router.post('/promote')
def promote(payload: dict, authorization: str = Header(None)):
    """Promote a version (filename) to be the stable categorizer.joblib. Admin only."""
    # auth check
    admin_email = os.environ.get('ADMIN_EMAIL', 'demo@local')
    user_email = None
    if authorization:
        parts = authorization.split()
        if len(parts) == 2 and parts[0].lower() == 'bearer':
            token = parts[1]
            payload_token = verify_token(token)
            if payload_token:
                user_email = payload_token.get('sub')
    if user_email != admin_email:
        raise HTTPException(status_code=403, detail='admin required')

    fname = payload.get('file') or payload.get('version')
    if not fname:
        raise HTTPException(status_code=400, detail='file/version required')
    mdir = os.path.join(os.path.dirname(__file__), '..', 'models')
    src = os.path.join(mdir, fname)
    dst = os.path.join(mdir, 'categorizer.joblib')
    if not os.path.exists(src):
        raise HTTPException(status_code=404, detail='source file not found')
    try:
        shutil.copyfile(src, dst)
        # reload in-memory model
        try:
            ModelManager.load_model()
        except Exception:
            pass
        return {'status': 'ok', 'promoted': fname}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
