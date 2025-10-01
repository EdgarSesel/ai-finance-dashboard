from fastapi.testclient import TestClient
from app.main import app
c = TestClient(app)
email='debug@example.com'
password='DebugPass123'
print('register')
r=c.post('/auth/register', json={'email':email,'password':password,'name':'Dbg'})
print(r.status_code, r.text)
print('login')
r2=c.post('/auth/login', json={'email':email,'password':password})
print(r2.status_code, r2.text)
if r2.status_code==200:
    token=r2.json()['access_token']
    print('me', c.get('/auth/me', headers={'Authorization':f'Bearer {token}'}).status_code)
