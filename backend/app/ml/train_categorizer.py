import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.naive_bayes import MultinomialNB
from sklearn.pipeline import Pipeline
import joblib
import os
import uuid
import json
from datetime import datetime

SAMPLE_CSV = os.path.join(os.path.dirname(__file__), 'sample_transactions.csv')
MODEL_DIR = os.path.join(os.path.dirname(__file__), '..', 'models')
os.makedirs(MODEL_DIR, exist_ok=True)


def train(csv_path: str = SAMPLE_CSV):
    df = pd.read_csv(csv_path)
    X = df['merchant_name'].fillna('')
    y = df['category']
    pipe = Pipeline([
        ('tfidf', TfidfVectorizer()),
        ('clf', MultinomialNB())
    ])
    pipe.fit(X, y)
    # Save a versioned model and also write a stable 'categorizer.joblib' for quick loading
    ts = datetime.utcnow().strftime('%Y%m%dT%H%M%SZ')
    vid = uuid.uuid4().hex[:8]
    version_name = f'categorizer-{ts}-{vid}.joblib'
    version_path = os.path.join(MODEL_DIR, version_name)
    joblib.dump(pipe, version_path)
    # write stable pointer (overwrite)
    stable_path = os.path.join(MODEL_DIR, 'categorizer.joblib')
    joblib.dump(pipe, stable_path)

    # update manifest
    manifest_path = os.path.join(MODEL_DIR, 'manifest.json')
    entry = {
        'version': version_name,
        'path': version_path,
        'created_at': ts,
        'rows': int(len(df))
    }
    try:
        if os.path.exists(manifest_path):
            with open(manifest_path, 'r', encoding='utf-8') as f:
                existing = json.load(f)
            # normalize existing into a list of versions
            if isinstance(existing, dict) and 'versions' in existing:
                versions = existing.get('versions') or []
            elif isinstance(existing, list):
                versions = existing
            else:
                versions = []
        else:
            versions = []
    except Exception:
        versions = []
    versions.append(entry)
    # write manifest as a dict with versions, current_version and last_trained to make
    # it easy for clients to surface model metadata
    manifest_obj = {
        'versions': versions,
        'current_version': version_name,
        'last_trained': ts
    }
    with open(manifest_path, 'w', encoding='utf-8') as f:
        json.dump(manifest_obj, f, indent=2)

    print('Saved model to', MODEL_DIR, 'version', version_name)


if __name__ == '__main__':
    train()
