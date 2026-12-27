// Returns Resend's message id only when Resend accepts the email, otherwise null.
export async function mail(to, subject, text, key) {
  try {
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + process.env.RESEND_API_KEY, "Content-Type": "application/json", "Idempotency-Key": key }, body: JSON.stringify({ from: process.env.MAIL_FROM, to, subject, text }), signal: AbortSignal.timeout(4000) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.id) console.error("Email not accepted", r.status);
    return r.ok && j.id ? j.id : null;
  } catch (e) { console.error("Email failed", e.message); return null; }
}
