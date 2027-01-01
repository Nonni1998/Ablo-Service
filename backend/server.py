from fastapi import FastAPI, APIRouter, Depends, HTTPException, status, BackgroundTasks, Request, UploadFile, File, Form
from fastapi.responses import HTMLResponse, JSONResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import asyncio
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
import uuid
import base64
import re
import time
import json
import urllib.request
import urllib.parse
from datetime import datetime, timezone, timedelta

import jwt
from passlib.context import CryptContext
from fastapi.security import OAuth2PasswordBearer

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection. Never let a missing/invalid MONGO_URL stop the API
# from starting: /api/health reports the error class (never the URL/secret).
mongo_url = os.environ.get('MONGO_URL', '').strip()
db_config_error = None
try:
    if not mongo_url:
        raise ValueError('MONGO_URL missing')
    client = AsyncIOMotorClient(mongo_url, serverSelectionTimeoutMS=5000)
except Exception as exc:  # invalid URI etc.
    db_config_error = type(exc).__name__
    client = AsyncIOMotorClient(
        'mongodb://127.0.0.1:27017', serverSelectionTimeoutMS=5000
    )
db = client[os.environ.get('DB_NAME', 'ablo_service').strip() or 'ablo_service']

# Auth config
JWT_SECRET = os.environ.get('JWT_SECRET_KEY', 'ablo_service_secret_change_me')
JWT_ALGORITHM = os.environ.get('JWT_ALGORITHM', 'HS256')
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.environ.get('ACCESS_TOKEN_EXPIRE_MINUTES', '10080'))  # 7 days

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")

# SendGrid email config
from sendgrid import SendGridAPIClient
from sendgrid.helpers.mail import Mail

SENDGRID_API_KEY = os.environ.get("SENDGRID_API_KEY", "")
SENDER_EMAIL = os.environ.get("SENDER_EMAIL", "")
AGENT_NOTIFY_EMAIL = os.environ.get("AGENT_NOTIFY_EMAIL", "")


def send_recharge_notification(client_nom: str, bet_id: str, amount: float, note: str = ""):
    """Send an email to the agent when a new recharge request is created. Fail-safe."""
    if not (SENDGRID_API_KEY and SENDER_EMAIL and AGENT_NOTIFY_EMAIL):
        return
    try:
        html = f"""
        <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden">
          <div style="background:#050A15;padding:20px 24px">
            <h2 style="color:#D4AF37;margin:0">ABLO SERVICE</h2>
            <p style="color:#CBD5E1;margin:4px 0 0">Nouvelle demande de recharge 1xBet</p>
          </div>
          <div style="padding:24px">
            <p style="font-size:15px;color:#0F172A">Une nouvelle demande de recharge vient d'être soumise :</p>
            <table style="width:100%;border-collapse:collapse;font-size:15px;color:#0F172A">
              <tr><td style="padding:8px 0;color:#64748B">Client</td><td style="padding:8px 0;font-weight:bold">{client_nom}</td></tr>
              <tr><td style="padding:8px 0;color:#64748B">ID 1xBet</td><td style="padding:8px 0;font-weight:bold">{bet_id}</td></tr>
              <tr><td style="padding:8px 0;color:#64748B">Montant</td><td style="padding:8px 0;font-weight:bold">{int(amount):,} FCFA</td></tr>
              <tr><td style="padding:8px 0;color:#64748B">Méthode/Réf.</td><td style="padding:8px 0">{note or '—'}</td></tr>
            </table>
            <p style="font-size:13px;color:#64748B;margin-top:20px">Connectez-vous à l'app ABLO SERVICE pour valider ou rejeter cette demande.</p>
          </div>
        </div>
        """
        message = Mail(
            from_email=SENDER_EMAIL,
            to_emails=AGENT_NOTIFY_EMAIL,
            subject=f"Nouvelle recharge : {client_nom} — {int(amount):,} FCFA",
            html_content=html,
        )
        sg = SendGridAPIClient(SENDGRID_API_KEY)
        sg.send(message)
        logger.info("Recharge notification email sent.")
    except Exception as e:
        logger.error(f"Failed to send recharge email: {e}")


def send_client_status_email(client_email: str, client_nom: str, bet_id: str, amount: float, status: str):
    """Notify the client when their recharge is validated or rejected. Fail-safe."""
    if not (SENDGRID_API_KEY and SENDER_EMAIL and client_email):
        return
    validated = status == "validee"
    titre = "Recharge validée ✅" if validated else "Recharge non aboutie"
    couleur = "#22C55E" if validated else "#EF4444"
    message_corps = (
        f"Votre compte 1xBet (ID {bet_id}) a été crédité de {int(amount):,} FCFA. Bonne chance !"
        if validated
        else f"Votre demande de recharge de {int(amount):,} FCFA (ID {bet_id}) n'a pas pu être validée. Contactez l'agent pour plus d'informations."
    )
    try:
        html = f"""
        <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden">
          <div style="background:#050A15;padding:20px 24px">
            <h2 style="color:#D4AF37;margin:0">ABLO SERVICE</h2>
            <p style="color:#CBD5E1;margin:4px 0 0">Partenaire officiel 1xBet</p>
          </div>
          <div style="padding:24px">
            <h3 style="color:{couleur};margin:0 0 12px">{titre}</h3>
            <p style="font-size:15px;color:#0F172A">Bonjour {client_nom},</p>
            <p style="font-size:15px;color:#0F172A">{message_corps}</p>
            <p style="font-size:13px;color:#64748B;margin-top:20px">Merci de votre confiance — ABLO SERVICE.</p>
          </div>
        </div>
        """
        message = Mail(
            from_email=SENDER_EMAIL,
            to_emails=client_email,
            subject=f"{titre} — {int(amount):,} FCFA",
            html_content=html,
        )
        sg = SendGridAPIClient(SENDGRID_API_KEY)
        sg.send(message)
        logger.info("Client status email sent.")
    except Exception as e:
        logger.error(f"Failed to send client status email: {e}")

app = FastAPI()
api_router = APIRouter(prefix="/api")


# ----------------------- Models -----------------------
class LeadCreate(BaseModel):
    nom: str
    telephone: str
    ville: str
    service: str

class Lead(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    nom: str
    telephone: str
    ville: str
    service: str
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class PromoCode(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    code: str
    label: str
    description: str

class UserRegister(BaseModel):
    nom: str
    email: str
    password: str
    role: str = "client"  # "client" or "agent"
    telephone: Optional[str] = None

class UserLogin(BaseModel):
    email: str
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    nom: str
    email: str
    role: str

class RechargeCreate(BaseModel):
    bet_id: str
    amount: float
    note: Optional[str] = None
    payment_method: Optional[str] = "Orange Money"
    transaction_number: Optional[str] = None
    proof_image: Optional[str] = None  # base64 data URI

class Recharge(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    client_id: str
    client_nom: str
    client_email: str
    bet_id: str
    amount: float
    status: str = "en_attente"  # en_attente | validee | rejetee
    note: Optional[str] = None
    payment_method: Optional[str] = "Orange Money"
    transaction_number: Optional[str] = None
    proof_image: Optional[str] = None
    agent_email: Optional[str] = None
    client_whatsapp: Optional[str] = None
    source: Optional[str] = "application"
    receipt_id: Optional[str] = None
    receipt_name: Optional[str] = None
    receipt_type: Optional[str] = None
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    updated_at: Optional[str] = None

class AdCreate(BaseModel):
    titre: str
    texte: Optional[str] = None
    image_url: Optional[str] = None
    lien: Optional[str] = None
    actif: bool = True

class Ad(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    titre: str
    texte: Optional[str] = None
    image_url: Optional[str] = None
    lien: Optional[str] = None
    actif: bool = True
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())

class MatchCreate(BaseModel):
    equipe1: str
    equipe2: str
    heure: str
    competition: Optional[str] = None
    date: Optional[str] = None  # YYYY-MM-DD, defaults to today (UTC)

class Match(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    equipe1: str
    equipe2: str
    heure: str
    competition: Optional[str] = None
    date: str = Field(default_factory=lambda: datetime.now(timezone.utc).strftime("%Y-%m-%d"))
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


# ----------------------- Helpers -----------------------
def hash_password(password: str) -> str:
    return pwd_context.hash(password)

def verify_password(plain: str, hashed: str) -> bool:
    return pwd_context.verify(plain, hashed)

def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, JWT_SECRET, algorithm=JWT_ALGORITHM)

async def get_current_user(token: str = Depends(oauth2_scheme)):
    cred_exc = HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Identifiants invalides")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        email = payload.get("sub")
        if email is None:
            raise cred_exc
    except jwt.PyJWTError:
        raise cred_exc
    user = await db.agents.find_one({"email": email})
    if user is None:
        raise cred_exc
    return user

async def require_agent(current=Depends(get_current_user)):
    if current.get("role") not in ("agent", "admin"):
        raise HTTPException(status_code=403, detail="Accès réservé aux agents")
    return current


# ----------------------- Routes -----------------------
@api_router.get("/")
async def root():
    return {"message": "Ablo Service API"}


@api_router.get("/health")
async def health():
    """Liveness + database check. Error class only, no secrets."""
    if db_config_error:
        return {"status": "ok", "db": "error", "error": db_config_error}
    try:
        await asyncio.wait_for(client.admin.command("ping"), timeout=6)
        return {"status": "ok", "db": "ok"}
    except Exception as exc:
        return {"status": "ok", "db": "error", "error": type(exc).__name__}

# Public: capture prospect
@api_router.post("/leads", response_model=Lead)
async def create_lead(payload: LeadCreate):
    lead = Lead(**payload.dict())
    await db.leads.insert_one(lead.dict())
    return lead

# Public: promo codes
@api_router.get("/promo-codes", response_model=List[PromoCode])
async def get_promo_codes():
    docs = await db.promo_codes.find().to_list(100)
    return [PromoCode(**{k: v for k, v in d.items() if k != "_id"}) for d in docs]

# Auth
@api_router.post("/auth/register", response_model=Token)
async def register(payload: UserRegister):
    existing = await db.agents.find_one({"email": payload.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="Cet email est déjà utilisé")
    role = payload.role if payload.role in ("client", "agent") else "client"
    user = {
        "id": str(uuid.uuid4()),
        "nom": payload.nom,
        "email": payload.email.lower(),
        "password": hash_password(payload.password),
        "role": role,
        "telephone": payload.telephone,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.agents.insert_one(user)
    token = create_access_token({"sub": user["email"]})
    return Token(access_token=token, nom=user["nom"], email=user["email"], role=role)

@api_router.post("/auth/login", response_model=Token)
async def login(payload: UserLogin):
    user = await db.agents.find_one({"email": payload.email.lower()})
    if not user or not verify_password(payload.password, user["password"]):
        raise HTTPException(status_code=401, detail="Email ou mot de passe incorrect")
    token = create_access_token({"sub": user["email"]})
    return Token(access_token=token, nom=user.get("nom", "Utilisateur"), email=user["email"], role=user.get("role", "client"))

@api_router.get("/auth/me")
async def me(current=Depends(get_current_user)):
    return {"nom": current.get("nom"), "email": current.get("email"), "role": current.get("role"), "telephone": current.get("telephone")}

# ---- Recharges ----
@api_router.post("/recharges", response_model=Recharge)
async def create_recharge(payload: RechargeCreate, background_tasks: BackgroundTasks, current=Depends(get_current_user)):
    if payload.amount <= 0:
        raise HTTPException(status_code=400, detail="Le montant doit être positif")
    rec = Recharge(
        client_id=current.get("id", ""),
        client_nom=current.get("nom", ""),
        client_email=current.get("email", ""),
        bet_id=payload.bet_id.strip(),
        amount=float(payload.amount),
        note=payload.note,
        payment_method=payload.payment_method or "Orange Money",
        transaction_number=payload.transaction_number,
        proof_image=payload.proof_image,
    )
    await db.recharges.insert_one(rec.dict())
    background_tasks.add_task(
        send_recharge_notification, rec.client_nom, rec.bet_id, rec.amount, rec.note or ""
    )
    return rec

@api_router.get("/recharges/mine", response_model=List[Recharge])
async def my_recharges(current=Depends(get_current_user)):
    docs = await db.recharges.find({"client_email": current.get("email")}).sort("created_at", -1).to_list(1000)
    return [Recharge(**{k: v for k, v in d.items() if k != "_id"}) for d in docs]

@api_router.get("/recharges", response_model=List[Recharge])
async def all_recharges(status_filter: Optional[str] = None, current=Depends(require_agent)):
    query = {"status": status_filter} if status_filter else {}
    docs = await db.recharges.find(query).sort("created_at", -1).to_list(2000)
    return [Recharge(**{k: v for k, v in d.items() if k != "_id"}) for d in docs]

@api_router.post("/recharges/{recharge_id}/validate", response_model=Recharge)
async def validate_recharge(recharge_id: str, background_tasks: BackgroundTasks, current=Depends(require_agent)):
    doc = await db.recharges.find_one({"id": recharge_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Demande introuvable")
    await db.recharges.update_one({"id": recharge_id}, {"$set": {
        "status": "validee", "agent_email": current.get("email"),
        "updated_at": datetime.now(timezone.utc).isoformat()}})
    doc = await db.recharges.find_one({"id": recharge_id})
    background_tasks.add_task(
        send_client_status_email, doc.get("client_email", ""), doc.get("client_nom", ""),
        doc.get("bet_id", ""), float(doc.get("amount", 0)), "validee"
    )
    return Recharge(**{k: v for k, v in doc.items() if k != "_id"})

@api_router.post("/recharges/{recharge_id}/reject", response_model=Recharge)
async def reject_recharge(recharge_id: str, background_tasks: BackgroundTasks, current=Depends(require_agent)):
    doc = await db.recharges.find_one({"id": recharge_id})
    if not doc:
        raise HTTPException(status_code=404, detail="Demande introuvable")
    await db.recharges.update_one({"id": recharge_id}, {"$set": {
        "status": "rejetee", "agent_email": current.get("email"),
        "updated_at": datetime.now(timezone.utc).isoformat()}})
    doc = await db.recharges.find_one({"id": recharge_id})
    background_tasks.add_task(
        send_client_status_email, doc.get("client_email", ""), doc.get("client_nom", ""),
        doc.get("bet_id", ""), float(doc.get("amount", 0)), "rejetee"
    )
    return Recharge(**{k: v for k, v in doc.items() if k != "_id"})

# Public: capture prospect (lead)
@api_router.get("/agent/leads", response_model=List[Lead])
async def agent_leads(current=Depends(require_agent)):
    docs = await db.leads.find().sort("created_at", -1).to_list(1000)
    return [Lead(**{k: v for k, v in d.items() if k != "_id"}) for d in docs]

@api_router.get("/agent/stats")
async def agent_stats(current=Depends(require_agent)):
    docs = await db.recharges.find().to_list(5000)
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    pending = sum(1 for d in docs if d.get("status") == "en_attente")
    validated = [d for d in docs if d.get("status") == "validee"]
    caisse = sum(float(d.get("amount", 0)) for d in validated)
    today_amount = sum(float(d.get("amount", 0)) for d in validated if str(d.get("updated_at") or "").startswith(today))
    return {
        "total": len(docs),
        "pending": pending,
        "validated": len(validated),
        "caisse": caisse,
        "today_amount": today_amount,
    }

@api_router.get("/agent/chart")
async def agent_chart(current=Depends(require_agent)):
    """Validated recharge amounts for the last 7 days."""
    docs = await db.recharges.find({"status": "validee"}).to_list(5000)
    from datetime import date as _date
    today = datetime.now(timezone.utc).date()
    jours = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"]
    result = []
    for i in range(6, -1, -1):
        d = today - timedelta(days=i)
        key = d.isoformat()
        total = sum(
            float(x.get("amount", 0))
            for x in docs
            if str(x.get("updated_at") or "").startswith(key)
        )
        result.append({"label": jours[d.weekday()], "value": total})
    return result


# ---- Publicités (ads) ----
@api_router.get("/ads", response_model=List[Ad])
async def get_ads():
    docs = await db.ads.find({"actif": {"$ne": False}}).sort("created_at", -1).to_list(100)
    return [Ad(**{k: v for k, v in d.items() if k != "_id"}) for d in docs]

@api_router.get("/agent/ads", response_model=List[Ad])
async def agent_ads(current=Depends(require_agent)):
    docs = await db.ads.find().sort("created_at", -1).to_list(100)
    return [Ad(**{k: v for k, v in d.items() if k != "_id"}) for d in docs]

@api_router.post("/agent/ads", response_model=Ad)
async def create_ad(payload: AdCreate, current=Depends(require_agent)):
    if not payload.titre.strip():
        raise HTTPException(status_code=400, detail="Le titre est obligatoire")
    ad = Ad(
        titre=payload.titre.strip(),
        texte=(payload.texte or "").strip() or None,
        image_url=(payload.image_url or "").strip() or None,
        lien=(payload.lien or "").strip() or None,
        actif=payload.actif,
    )
    await db.ads.insert_one(ad.dict())
    return ad

@api_router.delete("/agent/ads/{ad_id}")
async def delete_ad(ad_id: str, current=Depends(require_agent)):
    res = await db.ads.delete_one({"id": ad_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Publicité introuvable")
    return {"ok": True}

# ---- Matchs du jour ----
@api_router.get("/matches", response_model=List[Match])
async def get_matches(date: Optional[str] = None):
    day = date or datetime.now(timezone.utc).strftime("%Y-%m-%d")
    docs = await db.matches.find({"date": day}).sort("heure", 1).to_list(100)
    return [Match(**{k: v for k, v in d.items() if k != "_id"}) for d in docs]

@api_router.get("/agent/matches", response_model=List[Match])
async def agent_matches(current=Depends(require_agent)):
    docs = await db.matches.find().sort([("date", -1), ("heure", 1)]).to_list(200)
    return [Match(**{k: v for k, v in d.items() if k != "_id"}) for d in docs]

@api_router.post("/agent/matches", response_model=Match)
async def create_match(payload: MatchCreate, current=Depends(require_agent)):
    if not payload.equipe1.strip() or not payload.equipe2.strip() or not payload.heure.strip():
        raise HTTPException(status_code=400, detail="Équipes et heure obligatoires")
    match = Match(
        equipe1=payload.equipe1.strip(),
        equipe2=payload.equipe2.strip(),
        heure=payload.heure.strip(),
        competition=(payload.competition or "").strip() or None,
        date=(payload.date or "").strip() or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
    )
    await db.matches.insert_one(match.dict())
    return match

@api_router.delete("/agent/matches/{match_id}")
async def delete_match(match_id: str, current=Depends(require_agent)):
    res = await db.matches.delete_one({"id": match_id})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Match introuvable")
    return {"ok": True}


# ---- Lien client public /recharger ----
class PaymentSettings(BaseModel):
    orange_number: str = ""
    orange_holder: str = "ABLO SERVICE"
    orange_enabled: bool = True
    wave_number: str = ""
    wave_holder: str = "ABLO SERVICE"
    wave_enabled: bool = False
    instructions: str = "Envoyez le montant au numéro indiqué, puis joignez la facture ou la capture du paiement."

_rate_hits = {}

def _card_config():
    provider = os.environ.get("CARD_PAYMENT_PROVIDER", "").strip().lower()
    key = os.environ.get("CINETPAY_API_KEY", "").strip()
    site = os.environ.get("CINETPAY_SITE_ID", "").strip()
    return provider, key, site, bool(provider == "cinetpay" and key and site)

async def _payment_settings():
    doc = await db.payment_settings.find_one({"id": "main"}) or {}
    data = {k: v for k, v in doc.items() if k not in ("_id", "id")}
    defaults = PaymentSettings(
        orange_number=os.environ.get("ORANGE_MONEY_NUMBER", "54123381"),
        orange_holder=os.environ.get("ORANGE_MONEY_HOLDER", "ABLO SERVICE"),
        wave_number=os.environ.get("WAVE_NUMBER", ""),
        wave_holder=os.environ.get("WAVE_HOLDER", "ABLO SERVICE"),
        wave_enabled=bool(os.environ.get("WAVE_NUMBER", "")),
    ).dict()
    defaults.update({k: v for k, v in data.items() if k in defaults})
    return defaults

def _public_settings(settings):
    provider, _key, _site, card_ok = _card_config()
    return {**settings, "card_enabled": card_ok, "card_provider": provider or "cinetpay",
            "card_message": "Paiement par carte disponible." if card_ok else "Carte bancaire : activation du compte marchand requise (CinetPay). Utilisez Orange Money ou Wave pour le moment."}

@api_router.get("/payment-settings")
async def public_payment_settings():
    return _public_settings(await _payment_settings())

@api_router.put("/agent/payment-settings")
async def update_payment_settings(payload: PaymentSettings, current=Depends(require_agent)):
    data = payload.dict()
    for k in ("orange_number", "wave_number"):
        data[k] = re.sub(r"[^0-9+ ]", "", data[k] or "").strip()[:20]
    await db.payment_settings.update_one({"id": "main"}, {"$set": data}, upsert=True)
    return _public_settings(await _payment_settings())

def _check_rate(ip):
    now = time.time(); hits = [t for t in _rate_hits.get(ip, []) if now - t < 3600]
    if len(hits) >= 5:
        raise HTTPException(status_code=429, detail="Trop de demandes. Réessayez dans une heure ou contactez Ablo sur WhatsApp.")
    _rate_hits[ip] = hits

def _record_rate(ip):
    _rate_hits.setdefault(ip, []).append(time.time())

def _receipt_kind(data: bytes, ctype: str):
    if data.startswith(b"\xff\xd8\xff"): return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"): return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP": return "image/webp"
    if data.startswith(b"%PDF"): return "application/pdf"
    return None

async def _cinetpay_checkout(rec):
    _provider, key, site, ok = _card_config()
    if not ok: return None
    base = os.environ.get("PUBLIC_BASE_URL", "https://ablo-service-api.onrender.com").rstrip("/")
    body = json.dumps({"apikey": key, "site_id": site, "transaction_id": rec.id,
        "amount": int(rec.amount), "currency": "XOF", "description": f"Recharge 1xBet {rec.bet_id}",
        "notify_url": base + "/api/card-payment/notify", "return_url": base + "/recharger?carte=retour",
        "channels": "CREDIT_CARD", "lang": "fr", "customer_name": rec.client_nom,
        "customer_phone_number": rec.client_whatsapp or ""}).encode()
    req = urllib.request.Request("https://api-checkout.cinetpay.com/v2/payment", data=body,
        headers={"Content-Type": "application/json"})
    def call():
        with urllib.request.urlopen(req, timeout=20) as r: return json.loads(r.read().decode())
    result = await asyncio.to_thread(call)
    return (result.get("data") or {}).get("payment_url")

@api_router.post("/public-recharges")
async def create_public_recharge(request: Request, background_tasks: BackgroundTasks,
    nom: str = Form(...), whatsapp: str = Form(...), bet_id: str = Form(...),
    amount: float = Form(...), payment_method: str = Form(...),
    transaction_number: str = Form(""), note: str = Form(""), website: str = Form(""),
    receipt: Optional[UploadFile] = File(None)):
    if website.strip(): raise HTTPException(status_code=400, detail="Demande refusée")
    _check_rate(request.client.host if request.client else "unknown")
    nom = nom.strip()[:80]; bet_id = re.sub(r"\s", "", bet_id)
    wa = re.sub(r"[^0-9]", "", whatsapp)
    if len(nom) < 2: raise HTTPException(400, "Entrez votre nom")
    if not (8 <= len(wa) <= 15): raise HTTPException(400, "Numéro WhatsApp invalide")
    if not re.fullmatch(r"[0-9]{4,20}", bet_id): raise HTTPException(400, "ID 1xBet invalide (chiffres uniquement)")
    if amount < 100 or amount > 1000000: raise HTTPException(400, "Montant entre 100 et 1 000 000 FCFA")
    method = payment_method.strip()
    settings = await _payment_settings()
    if method == "Orange Money" and not (settings["orange_enabled"] and settings["orange_number"]):
        raise HTTPException(400, "Orange Money non disponible pour le moment")
    if method == "Wave" and not (settings["wave_enabled"] and settings["wave_number"]):
        raise HTTPException(400, "Wave non disponible : le numéro Wave n'est pas encore configuré par Ablo")
    if method == "Carte bancaire" and not _card_config()[3]:
        raise HTTPException(400, "Carte bancaire non activée : compte marchand CinetPay requis")
    if method not in ("Orange Money", "Wave", "Carte bancaire"):
        raise HTTPException(400, "Méthode de paiement invalide")
    receipt_id = receipt_name = receipt_type = proof = None
    if method in ("Orange Money", "Wave"):
        if receipt is None or not receipt.filename:
            raise HTTPException(400, "Joignez la facture ou la capture du paiement")
        data = await receipt.read(5 * 1024 * 1024 + 1)
        if len(data) > 5 * 1024 * 1024: raise HTTPException(400, "Facture trop lourde (maximum 5 Mo)")
        receipt_type = _receipt_kind(data, receipt.content_type or "")
        if not receipt_type: raise HTTPException(400, "Facture acceptée : image JPG, PNG, WebP ou PDF")
        receipt_id = str(uuid.uuid4()); receipt_name = (receipt.filename or "facture")[:120]
        b64 = base64.b64encode(data).decode()
        await db.receipts.insert_one({"id": receipt_id, "name": receipt_name, "type": receipt_type,
            "size": len(data), "data_b64": b64, "created_at": datetime.now(timezone.utc).isoformat()})
        if receipt_type.startswith("image/"): proof = f"data:{receipt_type};base64,{b64}"
    _record_rate(request.client.host if request.client else "unknown")
    rec = Recharge(client_id="", client_nom=nom, client_email="", client_whatsapp=wa,
        bet_id=bet_id, amount=float(amount), note=note.strip()[:300] or None,
        payment_method=method, transaction_number=transaction_number.strip()[:80] or None,
        proof_image=proof, source="lien_public", receipt_id=receipt_id,
        receipt_name=receipt_name, receipt_type=receipt_type)
    await db.recharges.insert_one(rec.dict())
    background_tasks.add_task(send_recharge_notification, rec.client_nom, rec.bet_id, rec.amount, method)
    checkout_url = None
    if method == "Carte bancaire":
        try: checkout_url = await _cinetpay_checkout(rec)
        except Exception as exc: logger.error("Card checkout failed (%s)", type(exc).__name__)
        if not checkout_url:
            await db.recharges.update_one({"id": rec.id}, {"$set": {"status": "rejetee"}})
            raise HTTPException(502, "Paiement carte indisponible, réessayez ou utilisez Orange Money")
    return {"ok": True, "id": rec.id, "status": rec.status, "checkout_url": checkout_url,
            "message": "Demande envoyée à Ablo Service. Elle sera vérifiée puis acceptée dans l'application."}

@api_router.post("/card-payment/notify")
async def card_payment_notify(request: Request):
    form = await request.form(); tx = str(form.get("cpm_trans_id") or "")
    _p, key, site, ok = _card_config()
    if not ok or not tx: return {"ok": False}
    body = json.dumps({"apikey": key, "site_id": site, "transaction_id": tx}).encode()
    req = urllib.request.Request("https://api-checkout.cinetpay.com/v2/payment/check", data=body,
        headers={"Content-Type": "application/json"})
    def call():
        with urllib.request.urlopen(req, timeout=20) as r: return json.loads(r.read().decode())
    try: result = await asyncio.to_thread(call)
    except Exception: return {"ok": False}
    if (result.get("data") or {}).get("status") == "ACCEPTED":
        await db.recharges.update_one({"id": tx}, {"$set": {"note": "Carte payée (CinetPay) — à valider"}})
    return {"ok": True}

@api_router.get("/agent/public-recharges")
async def agent_public_recharges(current=Depends(require_agent)):
    docs = await db.recharges.find({"source": "lien_public"}).sort("created_at", -1).to_list(500)
    out = []
    for d in docs:
        x = {k: v for k, v in d.items() if k != "_id"}
        if x.get("receipt_type") == "application/pdf": x["proof_image"] = None
        out.append(x)
    return out

@api_router.get("/agent/public-recharges/pending-count")
async def agent_public_pending_count(current=Depends(require_agent)):
    n = await db.recharges.count_documents({"source": "lien_public", "status": "en_attente"})
    return {"pending": n}

@api_router.get("/agent/receipts/{receipt_id}")
async def agent_receipt(receipt_id: str, current=Depends(require_agent)):
    doc = await db.receipts.find_one({"id": receipt_id})
    if not doc: raise HTTPException(404, "Facture introuvable")
    return {"name": doc.get("name"), "type": doc.get("type"), "size": doc.get("size"),
            "data_uri": f"data:{doc.get('type')};base64,{doc.get('data_b64')}"}

PUBLIC_PAGE = r"""<!doctype html><html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ablo Service — Recharger 1xBet</title><style>
*{box-sizing:border-box}body{margin:0;font-family:Arial,sans-serif;background:#050a15;color:#fff}
.wrap{max-width:560px;margin:auto;padding:22px 16px 40px}.brand{color:#d4af37;font-size:30px;font-weight:800;letter-spacing:1px}
.sub{color:#cbd5e1;margin:6px 0 20px}.card{background:#0e172a;border:1px solid #1e293b;border-radius:20px;padding:20px}
label{display:block;font-weight:700;margin:16px 0 7px}input,select,textarea{width:100%;padding:14px;border-radius:12px;border:1px solid #334155;background:#050a15;color:#fff;font-size:16px}
.methods{display:grid;gap:10px}.method{border:1px solid #334155;border-radius:14px;padding:14px;cursor:pointer}.method.sel{border-color:#d4af37;background:rgba(212,175,55,.1)}
.method small{display:block;color:#94a3b8;margin-top:4px}.paybox{background:rgba(212,175,55,.12);border:1px solid #d4af37;border-radius:14px;padding:14px;margin-top:14px;line-height:1.5}
.num{font-size:24px;font-weight:800;color:#d4af37;letter-spacing:1px}button{width:100%;margin-top:22px;padding:16px;border:0;border-radius:999px;background:#d4af37;color:#050a15;font-size:17px;font-weight:800}
button:disabled{opacity:.6}.msg{margin-top:16px;padding:14px;border-radius:12px;display:none;line-height:1.5}.ok{background:#052e16;color:#86efac}.err{background:#450a0a;color:#fca5a5}
.hp{position:absolute;left:-9999px}.note{color:#94a3b8;font-size:13px;line-height:1.5}</style></head><body><div class="wrap">
<div class="brand">ABLO SERVICE</div><p class="sub">Recharge 1xBet rapide et sécurisée. Payez, envoyez votre facture, Ablo valide dans son application.</p>
<form class="card" id="f">
<label>Votre nom *</label><input name="nom" required maxlength="80" placeholder="Nom complet">
<label>WhatsApp *</label><input name="whatsapp" required inputmode="tel" placeholder="Ex : 226 54 12 33 81">
<label>ID 1xBet *</label><input name="bet_id" required inputmode="numeric" placeholder="Votre identifiant 1xBet">
<label>Montant (FCFA) *</label><input name="amount" required type="number" min="100" max="1000000" step="1" placeholder="Ex : 5000">
<label>Méthode de paiement *</label><div class="methods" id="methods"></div>
<div class="paybox" id="paybox">Chargement des numéros…</div>
<label>Numéro / référence de transaction</label><input name="transaction_number" maxlength="80" placeholder="Si vous l'avez">
<label>Facture ou capture du paiement *</label><input name="receipt" type="file" accept="image/jpeg,image/png,image/webp,application/pdf">
<p class="note">Image JPG/PNG/WebP ou PDF, maximum 5 Mo. Sans facture, la demande Orange/Wave ne part pas.</p>
<label>Message (optionnel)</label><textarea name="note" rows="2" maxlength="300"></textarea>
<input class="hp" name="website" tabindex="-1" autocomplete="off">
<button id="btn">Envoyer ma demande</button><div class="msg" id="msg"></div></form>
<p class="note" style="text-align:center;margin-top:16px">Ablo Service vérifie le paiement avant de créditer votre compte 1xBet.</p></div>
<script>
let S=null,method='Orange Money';
const $=id=>document.getElementById(id);
function esc(s){return String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function render(){const m=[['Orange Money',S.orange_enabled&&S.orange_number,'Paiement manuel + facture'],
['Wave',S.wave_enabled&&S.wave_number,S.wave_number?'Paiement manuel + facture':'Numéro Wave pas encore configuré'],
['Carte bancaire',S.card_enabled,S.card_enabled?'Paiement sécurisé CinetPay':'Activation compte marchand requise']];
$('methods').innerHTML=m.map(x=>`<div class="method ${method===x[0]?'sel':''}" data-m="${x[0]}" style="${x[1]?'':'opacity:.55'}"><b>${x[0]}</b><small>${x[2]}</small></div>`).join('');
document.querySelectorAll('.method').forEach(e=>e.onclick=()=>{method=e.dataset.m;render()});
if(method==='Orange Money')$('paybox').innerHTML=`Envoyez le montant par <b>Orange Money</b> au :<br><span class="num">${esc(S.orange_number)}</span><br>Nom : <b>${esc(S.orange_holder)}</b><br>${esc(S.instructions)}`;
else if(method==='Wave')$('paybox').innerHTML=S.wave_number?`Envoyez le montant par <b>Wave</b> au :<br><span class="num">${esc(S.wave_number)}</span><br>Nom : <b>${esc(S.wave_holder)}</b><br>${esc(S.instructions)}`:'Wave arrive bientôt : Ablo doit encore ajouter son numéro Wave.';
else $('paybox').innerHTML=esc(S.card_message);}
fetch('/api/payment-settings').then(r=>r.json()).then(s=>{S=s;render()}).catch(()=>{$('paybox').textContent='Serveur en démarrage, rechargez la page dans une minute.'});
$('f').onsubmit=async e=>{e.preventDefault();const btn=$('btn'),msg=$('msg');btn.disabled=true;btn.textContent='Envoi…';msg.style.display='none';
const fd=new FormData(e.target);fd.set('payment_method',method);
try{const r=await fetch('/api/public-recharges',{method:'POST',body:fd});const d=await r.json();
if(!r.ok)throw new Error(d.detail||'Erreur');
if(d.checkout_url){location.href=d.checkout_url;return}
msg.className='msg ok';msg.textContent='✅ '+d.message;msg.style.display='block';e.target.reset();render();
}catch(err){msg.className='msg err';msg.textContent='❌ '+err.message;msg.style.display='block'}
btn.disabled=false;btn.textContent='Envoyer ma demande';};
</script></body></html>"""

@app.get("/recharger", response_class=HTMLResponse)
async def public_recharge_page():
    return HTMLResponse(PUBLIC_PAGE)

@app.get("/", response_class=HTMLResponse)
async def public_home_page():
    return HTMLResponse(PUBLIC_PAGE)


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(name)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)


@app.on_event("startup")
async def seed_data():
    # A database problem must not prevent the API from starting.
    try:
        await _seed_data_impl()
    except Exception as exc:
        logger.error(
            "Startup seed skipped, database unavailable (%s).",
            type(exc).__name__,
        )


async def _seed_data_impl():
    # Seed admin/agent account from environment only. No hardcoded passwords:
    # set ADMIN_EMAIL and ADMIN_PASSWORD on the host (e.g. Render dashboard).
    admin_email = os.environ.get("ADMIN_EMAIL", "").strip().lower()
    admin_password = os.environ.get("ADMIN_PASSWORD", "")
    if admin_email and admin_password:
        if not await db.agents.find_one({"email": admin_email}):
            await db.agents.insert_one({
                "id": str(uuid.uuid4()),
                "nom": os.environ.get("ADMIN_NAME", "Admin Ablo"),
                "email": admin_email,
                "password": hash_password(admin_password),
                "role": "agent",
                "created_at": datetime.now(timezone.utc).isoformat(),
            })
            logger.info("Admin agent seeded from environment.")
        else:
            await db.agents.update_one({"email": admin_email}, {"$set": {"role": "agent"}})
    else:
        logger.warning("ADMIN_EMAIL/ADMIN_PASSWORD not set: admin seed skipped.")
    # Optional demo client, only if explicitly configured via environment.
    demo_email = os.environ.get("DEMO_EMAIL", "").strip().lower()
    demo_password = os.environ.get("DEMO_PASSWORD", "")
    if demo_email and demo_password and not await db.agents.find_one({"email": demo_email}):
        await db.agents.insert_one({
            "id": str(uuid.uuid4()),
            "nom": "Client Demo",
            "email": demo_email,
            "password": hash_password(demo_password),
            "role": "client",
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        logger.info("Demo client seeded from environment.")
    # Seed promo codes
    if await db.promo_codes.count_documents({}) == 0:
        await db.promo_codes.insert_many([
            {"id": str(uuid.uuid4()), "code": "NBASSE90", "label": "Code VIP Principal",
             "description": "Jusqu'à 200% de bonus sur votre premier dépôt"},
            {"id": str(uuid.uuid4()), "code": "1x_590476", "label": "Code Promo Affiliation",
             "description": "Maximisez vos bonus pour tous vos nouveaux joueurs"},
        ])
        logger.info("Promo codes seeded.")


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
