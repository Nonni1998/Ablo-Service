"""Ablo Service backend integration tests."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL", "https://poster-to-app.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@ablo.com"
ADMIN_PASSWORD = "Admin1xbet!"


@pytest.fixture(scope="session")
def s():
    return requests.Session()


@pytest.fixture(scope="session")
def admin_token(s):
    r = s.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=20)
    assert r.status_code == 200, f"login failed: {r.status_code} {r.text}"
    return r.json()["access_token"]


# --- promo codes ---
def test_promo_codes_returns_two(s):
    r = s.get(f"{API}/promo-codes", timeout=20)
    assert r.status_code == 200
    data = r.json()
    assert isinstance(data, list) and len(data) >= 2
    codes = {p["code"] for p in data}
    assert "NBASSE90" in codes and "1x_590476" in codes
    for p in data:
        assert "_id" not in p
        assert {"id", "code", "label", "description"}.issubset(p.keys())


# --- leads ---
def test_create_lead_persists(s, admin_token):
    payload = {"nom": "TEST_Jean", "telephone": "54123381", "ville": "Beguedo", "service": "Master Compte"}
    r = s.post(f"{API}/leads", json=payload, timeout=20)
    assert r.status_code == 200, r.text
    created = r.json()
    assert created["nom"] == payload["nom"]
    assert created["telephone"] == payload["telephone"]
    assert created["service"] == payload["service"]
    assert "id" in created and "created_at" in created
    lead_id = created["id"]

    # Verify persisted via authed list
    r2 = s.get(f"{API}/agent/leads", headers={"Authorization": f"Bearer {admin_token}"}, timeout=20)
    assert r2.status_code == 200
    ids = [x["id"] for x in r2.json()]
    assert lead_id in ids


# --- auth ---
def test_login_admin_returns_token(s):
    r = s.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD}, timeout=20)
    assert r.status_code == 200
    body = r.json()
    assert body.get("access_token") and body.get("token_type") == "bearer"
    assert body.get("email") == ADMIN_EMAIL


def test_login_wrong_password(s):
    r = s.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": "wrong"}, timeout=20)
    assert r.status_code == 401


def test_register_new_agent(s):
    email = f"test_{uuid.uuid4().hex[:8]}@ablo.com"
    r = s.post(f"{API}/auth/register", json={"nom": "TEST Agent", "email": email, "password": "Secret123!"}, timeout=20)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["access_token"] and body["email"] == email

    # duplicate should 400
    r2 = s.post(f"{API}/auth/register", json={"nom": "TEST Agent", "email": email, "password": "Secret123!"}, timeout=20)
    assert r2.status_code == 400


# --- agent endpoints auth ---
def test_agent_leads_requires_auth(s):
    r = s.get(f"{API}/agent/leads", timeout=20)
    assert r.status_code == 401


def test_agent_leads_with_token(s, admin_token):
    r = s.get(f"{API}/agent/leads", headers={"Authorization": f"Bearer {admin_token}"}, timeout=20)
    assert r.status_code == 200
    assert isinstance(r.json(), list)


def test_agent_stats_with_token(s, admin_token):
    r = s.get(f"{API}/agent/stats", headers={"Authorization": f"Bearer {admin_token}"}, timeout=20)
    assert r.status_code == 200
    data = r.json()
    assert {"total", "today", "services"}.issubset(data.keys())
    assert isinstance(data["services"], dict)


def test_agent_stats_requires_auth(s):
    r = s.get(f"{API}/agent/stats", timeout=20)
    assert r.status_code == 401
