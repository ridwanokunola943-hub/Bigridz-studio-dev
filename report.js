export const STATUSES = ["new","contacted","in progress","awaiting payment","completed","cancelled"];
export const day = t => t ? new Date(t).toLocaleDateString("en-CA", { timeZone: "Africa/Lagos" }) : "";
export const naira = kobo => "₦" + (kobo / 100).toLocaleString("en-NG");
const has = (q, ...v) => !q || v.some(x => String(x || "").toLowerCase().includes(q.trim().toLowerCase()));
const inRange = (t, f) => (!f.from || day(t) >= f.from) && (!f.to || day(t) <= f.to);
export const filterEnquiries = (list, f) => list.filter(x => has(f.q, x.name, x.email, x.phone) && (!f.service || x.service === f.service) && (!f.status || x.status === f.status) && inRange(x.createdAt, f));
export const filterPayments = (list, f) => list.filter(p => has(f.q, p.email, p.reference) && (!f.service || p.service === f.service) && (!f.status || p.status === f.status) && inRange(p.createdAt, f) && (!f.min || p.expected >= f.min * 100) && (!f.max || p.expected <= f.max * 100));
export const paidOn = p => day(Date.parse(p.paidAt) || p.verifiedAt || p.createdAt);
const PAID = ["paid","partially refunded","refunded"];
export const net = p => PAID.includes(p.status) ? Math.max(0, (p.verifiedAmount ?? p.expected) - (p.refundedAmount || 0)) : 0;
export function stats(list, now = Date.now()) {
  const unique = [...new Map(list.map((p, i) => [p.reference ?? i, p])).values()];
  const paid = unique.filter(p => PAID.includes(p.status)), sum = l => l.reduce((n, p) => n + net(p), 0), today = day(now), count = (...s) => unique.filter(p => s.includes(p.status)).length;
  return { total: sum(paid), today: sum(paid.filter(p => paidOn(p) === today)), month: sum(paid.filter(p => paidOn(p).slice(0, 7) === today.slice(0, 7))),
    refunds: paid.reduce((n, p) => n + (p.refundedAmount || 0), 0), successful: paid.length, refunded: count("refunded"), partial: count("partially refunded"),
    pending: count("pending"), failed: count("failed","mismatch","reversed","not started"), abandoned: count("abandoned"), count: unique.length };
}
export const page = (list, n, size = 20) => { const pages = Math.max(1, Math.ceil(list.length / size)), p = Math.min(Math.max(n, 1), pages); return { p, pages, items: list.slice((p - 1) * size, p * size) }; };
// A leading =, +, - or @ would run as a formula in spreadsheet apps.
const cell = v => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replaceAll('"', '""')}"`; };
export const csv = (cols, rows) => [cols, ...rows.map(r => cols.map(c => r[c]))].map(r => r.map(cell).join(",")).join("\r\n");
