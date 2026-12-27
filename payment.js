import { db } from "./_lib.js";
import { mail } from "./_mail.js";

const PAID = ["paid","partially refunded","refunded"];
export const paystack = async (path, data) => {
  const r = await fetch("https://api.paystack.co/" + path, { method: data ? "POST" : "GET", headers: { Authorization: "Bearer " + process.env.PAYSTACK_SECRET_KEY, "Content-Type": "application/json" }, body: data && JSON.stringify(data), signal: AbortSignal.timeout(8000) });
  return r.json();
};

export async function notify(path, kind, to, subject, text) {
  if (!process.env.RESEND_API_KEY || !process.env.MAIL_FROM || !to) return;
  const node = db().ref(`${path}/emails/${kind}`), now = Date.now();
  const claim = await node.transaction(c => c && (c.accepted || now - c.at < 60000) ? undefined : { at: now, accepted: false });
  if (!claim.committed) return;
  const id = await mail(to, subject, text, `${path}/${kind}`);
  await node.set({ at: now, accepted: !!id, id });
}
export async function notifyPayment(reference, p) {
  const info = `Reference: ${reference}\nAmount: NGN ${p.expected / 100}\nStatus: ${p.status}`, path = "payments/" + reference, admin = process.env.ADMIN_EMAIL;
  if (PAID.includes(p.status)) await Promise.all([notify(path, "adminPaid", admin, "Payment received", info + "\n" + p.email), notify(path, "customerPaid", p.email, "Payment confirmed", info)]);
  else if (["failed","mismatch"].includes(p.status)) await notify(path, "adminFailed", admin, "Payment " + p.status, info + "\n" + p.email);
}

async function refunds(transactionId, amount) {
  const res = await paystack(`refund?transaction=${transactionId}&perPage=100`);
  if (!res.status) return null;
  const list = [...new Map(res.data.map((r, i) => [r.id ?? i, r])).values()].filter(r => r.status !== "failed" && String(r.transaction?.id ?? r.transaction) === String(transactionId));
  const total = f => Math.min(amount, list.filter(f).reduce((n, r) => n + Number(r.amount), 0));
  const done = total(r => r.status === "processed");
  return { refundedAmount: total(() => true), refundPending: total(r => r.status !== "processed"), status: done >= amount ? "refunded" : done > 0 ? "partially refunded" : "paid" };
}

// Every value written here comes from Paystack, so running it again gives the same result.
export async function verify(reference) {
  if (!/^BRP-[a-f0-9-]{36}$/.test(reference || "")) return "unknown";
  const node = db().ref("payments/" + reference);
  const saved = (await node.get()).val();
  if (!saved) return "unknown";
  const res = await paystack("transaction/verify/" + reference);
  if (!res.status) return PAID.includes(saved.status) ? saved.status : "pending";
  const t = res.data, wasPaid = PAID.includes(saved.status);
  const match = t.reference === reference && t.currency === "NGN" && t.amount === saved.expected;
  let update = { lastCheckedAt: Date.now() };
  if (wasPaid || ((t.status === "success" || t.status === "reversed") && match)) {
    const found = await refunds(t.id, saved.expected);
    // Fail loudly so Paystack retries a refund notice that could not be looked up.
    if (!found && wasPaid) throw new Error("Refund lookup failed");
    Object.assign(update, { status: wasPaid ? saved.status : "paid" }, found);
    if (t.status === "reversed" && !found?.refundedAmount) Object.assign(update, { status: "refunded", refundedAmount: saved.expected });
    if (!wasPaid) Object.assign(update, { verifiedAmount: t.amount, currency: t.currency, paidAt: t.paid_at || null, verifiedAt: Date.now() });
  } else {
    update.status = t.status === "success" ? "mismatch" : ["failed","abandoned","reversed"].includes(t.status) ? t.status : "pending";
    Object.assign(update, { verifiedAmount: t.amount ?? null, currency: t.currency || null, verifiedAt: Date.now() });
  }
  update.paystackStatus = t.status;
  let changed = false, result = saved;
  await node.transaction(c => {
    changed = false;
    if (!c) return c;
    // A slower, older check must never turn a paid record back into an unpaid one.
    if (PAID.includes(c.status) && !PAID.includes(update.status)) { result = c; return c; }
    changed = c.status !== update.status || (c.refundedAmount || 0) !== (update.refundedAmount ?? c.refundedAmount ?? 0);
    return result = { ...c, ...update };
  });
  if (changed) await db().ref(`payments/${reference}/history`).push({ at: Date.now(), status: result.status, refunded: result.refundedAmount || 0 });
  await notifyPayment(reference, { ...saved, ...result });
  return result.status;
}

export async function sync(limit = 15) {
  const all = [], now = Date.now();
  (await db().ref("payments").orderByChild("createdAt").limitToLast(500).get()).forEach(s => { all.push({ reference: s.key, ...s.val() }); });
  const due = all.filter(p => PAID.includes(p.status) || (["pending","abandoned","failed"].includes(p.status) && now - p.createdAt < 3 * 864e5))
    .sort((a, b) => (a.lastCheckedAt || 0) - (b.lastCheckedAt || 0)).slice(0, limit);
  let checked = 0, errors = 0;
  for (const p of due) {
    if (Date.now() - now > 40000) break;
    try { await verify(p.reference); checked++; } catch (e) { errors++; console.error(e.message); }
  }
  return { checked, errors };
}
