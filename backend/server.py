from fastapi import FastAPI, APIRouter, Depends, HTTPException, status, BackgroundTasks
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
