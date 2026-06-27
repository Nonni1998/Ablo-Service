from fastapi import FastAPI, APIRouter, Depends, HTTPException, status
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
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

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Auth config
JWT_SECRET = os.environ.get('JWT_SECRET_KEY', 'ablo_service_secret_change_me')
JWT_ALGORITHM = os.environ.get('JWT_ALGORITHM', 'HS256')
ACCESS_TOKEN_EXPIRE_MINUTES = int(os.environ.get('ACCESS_TOKEN_EXPIRE_MINUTES', '10080'))  # 7 days

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")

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

class AgentRegister(BaseModel):
    nom: str
    email: str
    password: str

class AgentLogin(BaseModel):
    email: str
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    nom: str
    email: str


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

async def get_current_agent(token: str = Depends(oauth2_scheme)):
    cred_exc = HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Identifiants invalides")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        email = payload.get("sub")
        if email is None:
            raise cred_exc
    except jwt.PyJWTError:
        raise cred_exc
    agent = await db.agents.find_one({"email": email})
    if agent is None:
        raise cred_exc
    return agent


# ----------------------- Routes -----------------------
@api_router.get("/")
async def root():
    return {"message": "Ablo Service API"}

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
async def register(payload: AgentRegister):
    existing = await db.agents.find_one({"email": payload.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="Cet email est déjà utilisé")
    agent = {
        "id": str(uuid.uuid4()),
        "nom": payload.nom,
        "email": payload.email.lower(),
        "password": hash_password(payload.password),
        "role": "agent",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.agents.insert_one(agent)
    token = create_access_token({"sub": agent["email"]})
    return Token(access_token=token, nom=agent["nom"], email=agent["email"])

@api_router.post("/auth/login", response_model=Token)
async def login(payload: AgentLogin):
    agent = await db.agents.find_one({"email": payload.email.lower()})
    if not agent or not verify_password(payload.password, agent["password"]):
        raise HTTPException(status_code=401, detail="Email ou mot de passe incorrect")
    token = create_access_token({"sub": agent["email"]})
    return Token(access_token=token, nom=agent.get("nom", "Agent"), email=agent["email"])

@api_router.get("/auth/me")
async def me(current=Depends(get_current_agent)):
    return {"nom": current.get("nom"), "email": current.get("email"), "role": current.get("role")}

# Protected: agent dashboard
@api_router.get("/agent/leads", response_model=List[Lead])
async def agent_leads(current=Depends(get_current_agent)):
    docs = await db.leads.find().sort("created_at", -1).to_list(1000)
    return [Lead(**{k: v for k, v in d.items() if k != "_id"}) for d in docs]

@api_router.get("/agent/stats")
async def agent_stats(current=Depends(get_current_agent)):
    total = await db.leads.count_documents({})
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    docs = await db.leads.find().to_list(5000)
    today_count = sum(1 for d in docs if str(d.get("created_at", "")).startswith(today))
    # breakdown by service
    services = {}
    for d in docs:
        s = d.get("service", "Autre")
        services[s] = services.get(s, 0) + 1
    return {"total": total, "today": today_count, "services": services}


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
    # Seed admin agent
    admin_email = "admin@ablo.com"
    if not await db.agents.find_one({"email": admin_email}):
        await db.agents.insert_one({
            "id": str(uuid.uuid4()),
            "nom": "Admin Ablo",
            "email": admin_email,
            "password": hash_password("Admin1xbet!"),
            "role": "admin",
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        logger.info("Admin agent seeded.")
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
