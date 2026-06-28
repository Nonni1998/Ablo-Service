"""Ablo Service backend tests (recharge 1xBet flow, agent/client roles)."""
import os
import uuid
import pytest
import requests
from dotenv import load_dotenv
from pathlib import Path

load_dotenv(Path(__file__).resolve().parents[1] / ".env")
BASE_URL = os.environ["EXPO_PUBLIC_BACKEND_URL"].rstrip("/") if os.environ.get("EXPO_PUBLIC_BACKEND_URL") else None
if not BASE_URL:
    # fallback to frontend .env
    fe_env = Path(__file__).resolve().parents[2] / "frontend" / ".env"
    if fe_env.exists():
        for line in fe_env.read_text().splitlines():
            if line.startswith("EXPO_PUBLIC_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().strip('"').rstrip("/")
                break

API = f"{BASE_URL}/api"

AGENT_EMAIL = "admin@ablo.com"
AGENT_PASS = "Admin1xbet!"
CLIENT_EMAIL = "client@ablo.com"
CLIENT_PASS = "Client1xbet!"


# ---------- fixtures ----------
@pytest.fixture(scope="module")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="module")
def agent_token(session):
    r = session.post(f"{API}/auth/login", json={"email": AGENT_EMAIL, "password": AGENT_PASS})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


@pytest.fixture(scope="module")
def client_token(session):
    r = session.post(f"{API}/auth/login", json={"email": CLIENT_EMAIL, "password": CLIENT_PASS})
    assert r.status_code == 200, r.text
    return r.json()["access_token"]


def hdr(t):
    return {"Authorization": f"Bearer {t}", "Content-Type": "application/json"}


# ---------- Auth ----------
class TestAuth:
    def test_register_client_role(self, session):
        email = f"TEST_client_{uuid.uuid4().hex[:8]}@ablo.test"
        r = session.post(f"{API}/auth/register", json={
            "nom": "Test Client", "email": email, "password": "Pass1234!", "role": "client"
        })
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["role"] == "client"
        assert "access_token" in body and len(body["access_token"]) > 20

    def test_register_agent_role(self, session):
        email = f"TEST_agent_{uuid.uuid4().hex[:8]}@ablo.test"
        r = session.post(f"{API}/auth/register", json={
            "nom": "Test Agent", "email": email, "password": "Pass1234!", "role": "agent"
        })
        assert r.status_code == 200, r.text
        assert r.json()["role"] == "agent"

    def test_register_duplicate_email_400(self, session):
        r = session.post(f"{API}/auth/register", json={
            "nom": "Dup", "email": AGENT_EMAIL, "password": "x", "role": "client"
        })
        assert r.status_code == 400

    def test_login_agent(self, session, agent_token):
        assert agent_token

    def test_login_client(self, session, client_token):
        assert client_token

    def test_login_invalid(self, session):
        r = session.post(f"{API}/auth/login", json={"email": AGENT_EMAIL, "password": "wrong"})
        assert r.status_code == 401

    def test_me_agent(self, session, agent_token):
        r = session.get(f"{API}/auth/me", headers=hdr(agent_token))
        assert r.status_code == 200
        b = r.json()
        assert b["email"] == AGENT_EMAIL
        assert b["role"] == "agent"

    def test_me_client(self, session, client_token):
        r = session.get(f"{API}/auth/me", headers=hdr(client_token))
        assert r.status_code == 200
        assert r.json()["role"] == "client"


# ---------- Promo codes ----------
class TestPromo:
    def test_promo_codes_two(self, session):
        r = session.get(f"{API}/promo-codes")
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list) and len(data) >= 2
        codes = {p["code"] for p in data}
        assert "NBASSE90" in codes


# ---------- Recharge flow ----------
class TestRecharge:
    created_id = None

    def test_create_recharge_client(self, session, client_token):
        r = session.post(f"{API}/recharges", headers=hdr(client_token),
                         json={"bet_id": "TEST_123456", "amount": 5000, "note": "TEST_OM_ref"})
        assert r.status_code == 200, r.text
        body = r.json()
        assert body["status"] == "en_attente"
        assert body["bet_id"] == "TEST_123456"
        assert body["amount"] == 5000
        assert body["client_email"] == CLIENT_EMAIL
        TestRecharge.created_id = body["id"]

    def test_create_recharge_invalid_amount(self, session, client_token):
        r = session.post(f"{API}/recharges", headers=hdr(client_token),
                         json={"bet_id": "TEST_X", "amount": 0})
        assert r.status_code == 400

    def test_create_recharge_no_auth_401(self, session):
        r = session.post(f"{API}/recharges", json={"bet_id": "X", "amount": 100})
        assert r.status_code == 401

    def test_my_recharges_contains_new(self, session, client_token):
        r = session.get(f"{API}/recharges/mine", headers=hdr(client_token))
        assert r.status_code == 200
        data = r.json()
        ids = [d["id"] for d in data]
        assert TestRecharge.created_id in ids

    def test_all_recharges_requires_agent_403_for_client(self, session, client_token):
        r = session.get(f"{API}/recharges", headers=hdr(client_token))
        assert r.status_code == 403

    def test_all_recharges_no_token_401(self, session):
        r = session.get(f"{API}/recharges")
        assert r.status_code == 401

    def test_all_recharges_agent_ok(self, session, agent_token):
        r = session.get(f"{API}/recharges", headers=hdr(agent_token))
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_filter_pending(self, session, agent_token):
        r = session.get(f"{API}/recharges?status_filter=en_attente", headers=hdr(agent_token))
        assert r.status_code == 200
        assert all(x["status"] == "en_attente" for x in r.json())

    def test_validate_recharge(self, session, agent_token):
        rid = TestRecharge.created_id
        assert rid
        r = session.post(f"{API}/recharges/{rid}/validate", headers=hdr(agent_token))
        assert r.status_code == 200
        body = r.json()
        assert body["status"] == "validee"
        assert body["agent_email"] == AGENT_EMAIL

    def test_validate_persisted_via_get(self, session, agent_token):
        rid = TestRecharge.created_id
        r = session.get(f"{API}/recharges?status_filter=validee", headers=hdr(agent_token))
        assert r.status_code == 200
        assert any(x["id"] == rid and x["status"] == "validee" for x in r.json())

    def test_validate_forbidden_for_client(self, session, client_token):
        # create another to test reject
        r = session.post(f"{API}/recharges", headers=hdr(client_token),
                         json={"bet_id": "TEST_999", "amount": 1500})
        assert r.status_code == 200
        rid2 = r.json()["id"]
        f = session.post(f"{API}/recharges/{rid2}/validate", headers=hdr(client_token))
        assert f.status_code == 403
        # leave rid2 for reject test
        TestRecharge._reject_id = rid2

    def test_reject_recharge(self, session, agent_token):
        rid = TestRecharge._reject_id
        r = session.post(f"{API}/recharges/{rid}/reject", headers=hdr(agent_token))
        assert r.status_code == 200
        assert r.json()["status"] == "rejetee"

    def test_validate_not_found_404(self, session, agent_token):
        r = session.post(f"{API}/recharges/does-not-exist/validate", headers=hdr(agent_token))
        assert r.status_code == 404


# ---------- Stats & Chart ----------
class TestAgentDashboard:
    def test_stats(self, session, agent_token):
        r = session.get(f"{API}/agent/stats", headers=hdr(agent_token))
        assert r.status_code == 200
        b = r.json()
        for k in ("total", "pending", "validated", "caisse", "today_amount"):
            assert k in b
        assert b["validated"] >= 1
        assert b["caisse"] >= 5000

    def test_chart(self, session, agent_token):
        r = session.get(f"{API}/agent/chart", headers=hdr(agent_token))
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list) and len(data) == 7
        assert all("label" in d and "value" in d for d in data)

    def test_stats_forbidden_client(self, session, client_token):
        r = session.get(f"{API}/agent/stats", headers=hdr(client_token))
        assert r.status_code == 403

    def test_chart_forbidden_client(self, session, client_token):
        r = session.get(f"{API}/agent/chart", headers=hdr(client_token))
        assert r.status_code == 403

    def test_stats_no_token_401(self, session):
        r = session.get(f"{API}/agent/stats")
        assert r.status_code == 401
