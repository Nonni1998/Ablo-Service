"""Ablo Service backend integration tests - iteration 2 (recharges flow)."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@ablo.com"
ADMIN_PASSWORD = "Admin1xbet!"
CLIENT_EMAIL = "client@ablo.com"
CLIENT_PASSWORD = "Client1xbet!"


@pytest.fixture(scope="session")
def s():
    return requests.Session()


def _login(s, email, password):
    r = s.post(f"{API}/auth/login", json={"email": email, "password": password}, timeout=20)
    assert r.status_code == 200, f"login {email} failed: {r.status_code} {r.text}"
    return r.json()


@pytest.fixture(scope="session")
def admin_token(s):
    return _login(s, ADMIN_EMAIL, ADMIN_PASSWORD)["access_token"]


@pytest.fixture(scope="session")
def client_token(s):
    return _login(s, CLIENT_EMAIL, CLIENT_PASSWORD)["access_token"]


def _h(tok):
    return {"Authorization": f"Bearer {tok}"}


# --- public ---
def test_promo_codes_returns_seeded(s):
    r = s.get(f"{API}/promo-codes", timeout=20)
    assert r.status_code == 200
    data = r.json()
    assert isinstance(data, list) and len(data) >= 2
    codes = {p["code"] for p in data}
    assert "NBASSE90" in codes and "1x_590476" in codes
    for p in data:
        assert "_id" not in p


# --- auth ---
def test_login_admin_returns_token_and_role(s):
    body = _login(s, ADMIN_EMAIL, ADMIN_PASSWORD)
    assert body["role"] == "agent"
    assert body["email"] == ADMIN_EMAIL
    assert body["access_token"] and body["token_type"] == "bearer"


def test_login_client_returns_role_client(s):
    body = _login(s, CLIENT_EMAIL, CLIENT_PASSWORD)
    assert body["role"] == "client"
    assert body["email"] == CLIENT_EMAIL


def test_login_wrong_password(s):
    r = s.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": "wrong"}, timeout=20)
    assert r.status_code == 401


def test_register_client_and_agent_roles(s):
    # client
    e1 = f"test_cli_{uuid.uuid4().hex[:8]}@ablo.com"
    r = s.post(f"{API}/auth/register", json={"nom": "TEST Client", "email": e1, "password": "Secret123!", "role": "client"}, timeout=20)
    assert r.status_code == 200, r.text
    assert r.json()["role"] == "client"
    # agent
    e2 = f"test_agt_{uuid.uuid4().hex[:8]}@ablo.com"
    r2 = s.post(f"{API}/auth/register", json={"nom": "TEST Agent", "email": e2, "password": "Secret123!", "role": "agent"}, timeout=20)
    assert r2.status_code == 200
    assert r2.json()["role"] == "agent"
    # duplicate -> 400
    r3 = s.post(f"{API}/auth/register", json={"nom": "x", "email": e1, "password": "Secret123!"}, timeout=20)
    assert r3.status_code == 400


def test_me_endpoint_returns_role(s, client_token):
    r = s.get(f"{API}/auth/me", headers=_h(client_token), timeout=20)
    assert r.status_code == 200
    me = r.json()
    assert me["email"] == CLIENT_EMAIL and me["role"] == "client"


# --- recharges (client) ---
def test_client_can_create_recharge_pending(s, client_token):
    payload = {"bet_id": f"TESTBET{uuid.uuid4().hex[:6]}", "amount": 1500.0, "note": "TEST_OM"}
    r = s.post(f"{API}/recharges", json=payload, headers=_h(client_token), timeout=20)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["status"] == "en_attente"
    assert body["amount"] == 1500.0
    assert body["bet_id"] == payload["bet_id"]
    assert body["client_email"] == CLIENT_EMAIL
    assert "_id" not in body
    # GET mine
    r2 = s.get(f"{API}/recharges/mine", headers=_h(client_token), timeout=20)
    assert r2.status_code == 200
    ids = [x["id"] for x in r2.json()]
    assert body["id"] in ids


def test_create_recharge_rejects_negative_amount(s, client_token):
    r = s.post(f"{API}/recharges", json={"bet_id": "x", "amount": -10}, headers=_h(client_token), timeout=20)
    assert r.status_code == 400


def test_recharges_mine_isolated_per_user(s, client_token):
    # Create a fresh client and ensure /mine returns only their data
    e = f"test_iso_{uuid.uuid4().hex[:8]}@ablo.com"
    reg = s.post(f"{API}/auth/register", json={"nom": "Iso", "email": e, "password": "Secret123!", "role": "client"}, timeout=20)
    tok = reg.json()["access_token"]
    r = s.get(f"{API}/recharges/mine", headers=_h(tok), timeout=20)
    assert r.status_code == 200
    assert r.json() == []  # brand new user


# --- agent access control ---
def test_client_forbidden_on_agent_recharges_list(s, client_token):
    r = s.get(f"{API}/recharges", headers=_h(client_token), timeout=20)
    assert r.status_code == 403


def test_client_forbidden_on_agent_stats(s, client_token):
    r = s.get(f"{API}/agent/stats", headers=_h(client_token), timeout=20)
    assert r.status_code == 403


def test_unauthenticated_recharges_list_401(s):
    r = s.get(f"{API}/recharges", timeout=20)
    assert r.status_code == 401


# --- agent recharge management ---
def test_agent_lists_and_filters_recharges(s, admin_token):
    r = s.get(f"{API}/recharges", headers=_h(admin_token), timeout=20)
    assert r.status_code == 200
    assert isinstance(r.json(), list)
    r2 = s.get(f"{API}/recharges?status_filter=en_attente", headers=_h(admin_token), timeout=20)
    assert r2.status_code == 200
    for d in r2.json():
        assert d["status"] == "en_attente"


def test_agent_validates_recharge_updates_status_and_caisse(s, client_token, admin_token):
    # Create new pending recharge
    amt = 2500.0
    rec = s.post(f"{API}/recharges", json={"bet_id": "TEST_VAL", "amount": amt}, headers=_h(client_token), timeout=20).json()
    rid = rec["id"]

    # caisse before
    stats_before = s.get(f"{API}/agent/stats", headers=_h(admin_token), timeout=20).json()
    caisse_before = float(stats_before["caisse"])

    # validate
    r = s.post(f"{API}/recharges/{rid}/validate", headers=_h(admin_token), timeout=20)
    assert r.status_code == 200, r.text
    assert r.json()["status"] == "validee"
    assert r.json()["agent_email"] == ADMIN_EMAIL

    # caisse after = before + amt
    stats_after = s.get(f"{API}/agent/stats", headers=_h(admin_token), timeout=20).json()
    assert {"total", "pending", "validated", "caisse", "today_amount"}.issubset(stats_after.keys())
    assert float(stats_after["caisse"]) == pytest.approx(caisse_before + amt, abs=0.01)


def test_agent_rejects_recharge(s, client_token, admin_token):
    rec = s.post(f"{API}/recharges", json={"bet_id": "TEST_REJ", "amount": 999}, headers=_h(client_token), timeout=20).json()
    rid = rec["id"]
    r = s.post(f"{API}/recharges/{rid}/reject", headers=_h(admin_token), timeout=20)
    assert r.status_code == 200
    assert r.json()["status"] == "rejetee"
    # confirm via filter
    listed = s.get(f"{API}/recharges?status_filter=rejetee", headers=_h(admin_token), timeout=20).json()
    assert rid in [x["id"] for x in listed]


def test_validate_unknown_recharge_404(s, admin_token):
    r = s.post(f"{API}/recharges/{uuid.uuid4()}/validate", headers=_h(admin_token), timeout=20)
    assert r.status_code == 404
