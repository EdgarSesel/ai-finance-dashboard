import os
import sys

# ensure the workspace backend folder is on sys.path so `import app` works
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))
from app.main import app


async def test_register_login_me_integration(async_client):
    email = "intuser@example.com"
    password = "IntP@ssw0rd"

    # Register
    r = await async_client.post("/auth/register", json={"email": email, "password": password, "name": "Integration User"})
    assert r.status_code == 200
    data = r.json()
    assert "access_token" in data
    token = data["access_token"]

    # Login
    r2 = await async_client.post("/auth/login", json={"email": email, "password": password})
    assert r2.status_code == 200
    data2 = r2.json()
    assert "access_token" in data2

    # Me
    headers = {"Authorization": f"Bearer {token}"}
    r3 = await async_client.get("/auth/me", headers=headers)
    assert r3.status_code == 200
    data3 = r3.json()
    assert data3.get("email") == email
