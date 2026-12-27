import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getDatabase } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js";
export const app = initializeApp({
  apiKey: "AIzaSyCPeVeJGI97Ct4_fKL132i0PuYHGamPGEg",
  authDomain: "bigridz-studio-dev.firebaseapp.com",
  databaseURL: "https://bigridz-studio-dev-default-rtdb.firebaseio.com",
  projectId: "bigridz-studio-dev",
  appId: "1:968299778862:web:3ebe3f94f503a4941e60bf"
});
export const db = getDatabase(app);
export const SERVICES = [
  ["web","Website Development","Fast, responsive websites for your business."],
  ["webapp","Web Application Development","Custom apps that run in the browser."],
  ["shop","E-commerce Development","Online stores with carts and checkout."],
  ["software","Software Development","Software built around your workflow."],
  ["payments","Payment System Integration","Accept payments securely online."],
  ["design","Graphic Design","Flyers, social graphics and print."],
  ["brand","Branding & Visual Identity","Logos, colours and brand systems."],
  ["ai","AI Automation","Automate repetitive business tasks."],
  ["digital","Digital Business Solutions","Tools to take your business online."]
].map(([id, name, text]) => ({ id, name, text, price: 0 }));
export function h(tag, props = {}, ...kids) {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...kids);
  return el;
}
export const safeImage = u => /^(https:\/\/|data:image\/(jpeg|png|webp);base64,)/.test(u || "");
SERVICES.forEach(s => Object.assign(s, { mode: "request", available: true }));
export async function loadServices() {
  const { ref, get } = await import("https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js");
  const saved = (await get(ref(db, "public/services"))).val();
  if (saved) return void SERVICES.splice(0, SERVICES.length, ...Object.entries(saved).map(([id, s]) => ({ id, ...s })).sort((a, b) => a.order - b.order));
  const old = (await get(ref(db, "public/prices"))).val() || {};
  SERVICES.forEach(s => { if (old[s.id]) Object.assign(s, { mode: "fixed", price: old[s.id] }); });
}
