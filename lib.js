import { createHash } from "node:crypto";
import { initializeApp, getApps, cert } from "firebase-admin/app";
import { getDatabase } from "firebase-admin/database";

export function db() {
  if (!getApps().length) initializeApp({ credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)), databaseURL: "https://bigridz-studio-dev-default-rtdb.firebaseio.com" });
  return getDatabase();
}
export const sha = s => createHash("sha256").update(s).digest("hex");
export const fail = (error, status = 400) => Response.json({ error }, { status });
export const isEmail = e => typeof e === "string" && e.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
export async function body(request) {
  const raw = await request.text();
  if (raw.length > 10000) return {};
  try { return JSON.parse(raw) || {}; } catch { return {}; }
}
export async function limited(request, scope, max) {
  const ip = (request.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
  const window = Math.floor(Date.now() / 600000);
  const r = await db().ref(`rate/${sha(scope + ip)}`).transaction(c => !c || c.window !== window ? { window, n: 1 } : c.n >= max ? undefined : { window, n: c.n + 1 });
  return !r.committed;
}
const DEFAULTS = { web: "Website Development", webapp: "Web Application Development", shop: "E-commerce Development", software: "Software Development", payments: "Payment System Integration", design: "Graphic Design", brand: "Branding & Visual Identity", ai: "AI Automation", digital: "Digital Business Solutions" };
export async function catalog() {
  const saved = (await db().ref("public/services").get()).val();
  if (saved) return saved;
  const old = (await db().ref("public/prices").get()).val() || {};
  return Object.fromEntries(Object.entries(DEFAULTS).map(([id, name]) => [id, { name, available: true, mode: old[id] ? "fixed" : "request", price: old[id] || 0 }]));
}
