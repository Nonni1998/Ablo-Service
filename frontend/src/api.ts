import { storage } from "@/src/utils/storage";

const BASE = process.env.EXPO_PUBLIC_BACKEND_URL;
export const API = `${BASE}/api`;
export const PUBLIC_LINK = `${BASE}/recharger`;

const TOKEN_KEY = "ablo_token";

export async function getToken(): Promise<string | null> {
  return await storage.secureGet(TOKEN_KEY, null as any);
}
export async function setToken(token: string) {
  await storage.secureSet(TOKEN_KEY, token);
}
export async function clearToken() {
  await storage.secureRemove(TOKEN_KEY);
}

async function request(path: string, options: RequestInit = {}, auth = false) {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string>),
  };
  if (auth) {
    const token = await getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${API}${path}`, { ...options, headers });
  const text = await res.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const detail = (data && data.detail) || "Une erreur est survenue";
    throw new Error(typeof detail === "string" ? detail : "Erreur serveur");
  }
  return data;
}

export const api = {
  createLead: (body: { nom: string; telephone: string; ville: string; service: string }) =>
    request("/leads", { method: "POST", body: JSON.stringify(body) }),
  getPromoCodes: () => request("/promo-codes"),
  register: (body: { nom: string; email: string; password: string; role?: string; telephone?: string }) =>
    request("/auth/register", { method: "POST", body: JSON.stringify(body) }),
  login: (body: { email: string; password: string }) =>
    request("/auth/login", { method: "POST", body: JSON.stringify(body) }),
  me: () => request("/auth/me", {}, true),
  // Recharges
  createRecharge: (body: { bet_id: string; amount: number; note?: string; payment_method?: string; transaction_number?: string; proof_image?: string }) =>
    request("/recharges", { method: "POST", body: JSON.stringify(body) }, true),
  myRecharges: () => request("/recharges/mine", {}, true),
  allRecharges: (statusFilter?: string) =>
    request(`/recharges${statusFilter ? `?status_filter=${statusFilter}` : ""}`, {}, true),
  validateRecharge: (id: string) => request(`/recharges/${id}/validate`, { method: "POST" }, true),
  rejectRecharge: (id: string) => request(`/recharges/${id}/reject`, { method: "POST" }, true),
  agentLeads: () => request("/agent/leads", {}, true),
  agentStats: () => request("/agent/stats", {}, true),
  agentChart: () => request("/agent/chart", {}, true),
  // Publicités
  getAds: () => request("/ads"),
  agentAds: () => request("/agent/ads", {}, true),
  createAd: (body: { titre: string; texte?: string; image_url?: string; lien?: string }) =>
    request("/agent/ads", { method: "POST", body: JSON.stringify(body) }, true),
  deleteAd: (id: string) => request(`/agent/ads/${id}`, { method: "DELETE" }, true),
  // Matchs du jour
  getMatches: (date?: string) => request(`/matches${date ? `?date=${date}` : ""}`),
  agentMatches: () => request("/agent/matches", {}, true),
  createMatch: (body: { equipe1: string; equipe2: string; heure: string; competition?: string; date?: string }) =>
    request("/agent/matches", { method: "POST", body: JSON.stringify(body) }, true),
  deleteMatch: (id: string) => request(`/agent/matches/${id}`, { method: "DELETE" }, true),
  // Lien client public
  paymentSettings: () => request("/payment-settings"),
  updatePaymentSettings: (body: any) => request("/agent/payment-settings", { method: "PUT", body: JSON.stringify(body) }, true),
  agentPublicRecharges: () => request("/agent/public-recharges", {}, true),
  agentPublicPendingCount: () => request("/agent/public-recharges/pending-count", {}, true),
  agentReceipt: (id: string) => request(`/agent/receipts/${id}`, {}, true),
};
