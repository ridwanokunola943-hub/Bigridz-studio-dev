import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { h, SERVICES, loadServices } from "./firebase.js";
import { auth } from "./admin.js";
import { STATUSES, day, naira, net, csv, paidOn } from "./reports.js";

const root = h("section");
document.getElementById("main").before(root);
const msg = h("p", { role: "status" });
const when = t => t ? new Date(t).toLocaleString("en-NG", { timeZone: "Africa/Lagos" }) : "—";
const button = (textContent, onclick) => h("button", { type: "button", textContent, onclick });
function download(name, text) {
  const a = h("a", { href: URL.createObjectURL(new Blob(["\ufeff" + text], { type: "text/csv" })), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function api(data) {
  const r = await fetch("/api/admin", { method: "POST", headers: { Authorization: "Bearer " + await auth.currentUser.getIdToken(), "Content-Type": "application/json" }, body: JSON.stringify(data) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "The request failed.");
  return j;
}
const safely = async fn => { msg.textContent = "Working…"; try { msg.textContent = (await fn()) || ""; } catch (e) { msg.textContent = e.message; } };
const call = data => safely(async () => {
  const j = await api(data);
  await refresh();
  return j.status ? "Paystack result: " + j.status : j.checked != null ? `Checked ${j.checked} with Paystack, ${j.errors} errors.` : "Saved.";
});
function enquiryCard(x) {
  const id = x.reference;
  const status = h("select", { onchange: e => call({ action: "status", id, status: e.target.value }) }, ...STATUSES.map(s => h("option", { textContent: s })));
  status.value = x.status;
  const [name, email, phone] = ["name","email","phone"].map(k => h("input", { value: x[k], ariaLabel: k }));
  const note = h("textarea", { ariaLabel: "Private note", maxLength: 2000 });
  const digits = x.phone.replace(/\D/g, "").replace(/^0/, "234");
  return h("details", {}, h("summary", { textContent: `${x.name} · ${x.service} · ${x.status} · ${day(x.createdAt)}` }),
    h("pre", { textContent: `${id}\nSubmitted: ${when(x.createdAt)}\n${x.business || ""}\nBudget: ${x.budget || "—"}\n\n${x.message}\n\n${x.extra || ""}` }),
    h("a", { href: "https://wa.me/" + digits, target: "_blank", rel: "noopener noreferrer", textContent: "WhatsApp" }), " · ",
    h("a", { href: "mailto:" + encodeURIComponent(x.email).replace("%40", "@"), textContent: "Email" }),
    h("label", {}, "Status", status), name, email, phone, button("Save contact", () => call({ action: "contact", id, name: name.value, email: email.value, phone: phone.value })),
    note, button("Add note", () => call({ action: "note", id, note: note.value })),
    h("pre", { textContent: "Emails: " + emails(x) + "\nNotes:\n" + Object.values(x.notes || {}).map(n => `${when(n.at)} ${n.by}: ${n.text}`).join("\n") + "\n\nHistory:\n" + Object.values(x.history || {}).map(n => `${when(n.at)} ${n.by}: ${n.change}`).join("\n") }),
    button("Delete enquiry", () => confirm("Delete this enquiry permanently?") && call({ action: "delete", id })));
}

const emails = x => Object.entries(x.emails || {}).map(([k, v]) => `${k}: ${v.accepted ? "accepted by Resend" : "not accepted"}`).join(", ") || "none recorded";
const paymentCard = t => h("details", {}, h("summary", { textContent: `${naira(t.expected)} · ${t.status} · ${t.email}` }),
  h("pre", { textContent: `Reference: ${t.reference}\nService: ${t.service}\nExpected: ${naira(t.expected)}\nVerified: ${t.verifiedAmount != null ? naira(t.verifiedAmount) : "—"}\nRefunded: ${naira(t.refundedAmount || 0)} (pending ${naira(t.refundPending || 0)})\nNet: ${naira(net(t))}\nCurrency: ${t.currency || "NGN"}\nResult: ${t.paystackStatus || "not checked"}\nStarted: ${when(t.createdAt)}\nPaid: ${when(t.paidAt)}\nVerified on: ${when(t.verifiedAt)}\nEmails: ${emails(t)}\n` + Object.values(t.history || {}).map(c => `${when(c.at)} ${c.status}`).join("\n") }),
  button("Check with Paystack", () => call({ action: "reverify", id: t.reference })));

const ECOLS = ["reference","name","email","phone","service","status","budget","message","createdAt"];
const PCOLS = ["reference","email","service","status","amountNGN","refundedNGN","netNGN","createdAt","paidAt","verifiedAt"];
async function exportRows(kind, filters, name, keep = () => true) {
  const { items, partial, cursor } = await api({ action: "export", kind, filters });
  const rows = items.filter(keep).map(t => ({ ...t, amountNGN: t.expected / 100, refundedNGN: (t.refundedAmount || 0) / 100, netNGN: net(t) / 100, createdAt: when(t.createdAt), verifiedAt: when(t.verifiedAt) }));
  download(name, csv(kind === "payments" ? PCOLS : ECOLS, rows));
  return `${rows.length} rows exported.` + (partial || cursor ? " The limit was reached, so narrow the dates for the rest." : "");
}

function panel(kind, title, fields, card, extra = []) {
  const inputs = {}, box = h("div"), state = { cursors: [null], filters: {} };
  const load = async () => {
    const j = await api({ action: "list", kind, filters: state.filters, cursor: state.cursors.at(-1) });
    box.replaceChildren(h("p", { textContent: `Page ${state.cursors.length} · ${j.items.length} shown` + (j.partial ? " (search paused; press Next to continue)" : "") }), ...j.items.map(card),
      ...(state.cursors.length > 1 ? [button("Previous", () => { state.cursors.pop(); safely(load); })] : []),
      ...(j.cursor ? [button("Next", () => { state.cursors.push(j.cursor); safely(load); })] : []));
  };
  const controls = fields.map(([key, label, type, options]) => {
    const el = inputs[key] = options ? h("select", { ariaLabel: label }, h("option", { value: "", textContent: "All" }), ...options.map(([value, textContent]) => h("option", { value, textContent }))) : h("input", { type, ariaLabel: label });
    return h("label", {}, label, el);
  });
  const read = () => Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value]));
  const el = h("details", {}, h("summary", { textContent: title }), ...controls,
    button("Apply filters", () => { state.filters = read(); state.cursors = [null]; safely(load); }),
    button("Export filtered CSV", () => safely(() => exportRows(kind, read(), kind + "-filtered.csv"))), ...extra, box);
  return { el, load };
}

let refresh = async () => {};
async function render() {
  await loadServices();
  const overview = h("pre"), opts = list => list.map(v => [v, v]);
  const e = panel("enquiries", "Enquiries", [["q","Name, email or phone","search"],["service","Service","",opts(SERVICES.map(s => s.name))],["status","Status","",opts(STATUSES)],["from","From","date"],["to","To","date"]], enquiryCard);
  const month = h("input", { type: "month", value: day(Date.now()).slice(0, 7), ariaLabel: "Report month" });
  const p = panel("payments", "Payments", [["q","Email or reference","search"],["service","Service","",[...SERVICES.map(s => [s.id, s.name]), ["other","Other"]]],["status","Status","",opts(["pending","paid","partially refunded","refunded","failed","abandoned","mismatch","reversed","not started"])],["from","From","date"],["to","To","date"],["min","Minimum ₦","number"],["max","Maximum ₦","number"]], paymentCard, [
    button("Export all CSV", () => safely(() => exportRows("payments", {}, "payments.csv"))), button("Sync with Paystack", () => call({ action: "sync" })),
    h("label", {}, "Monthly report (verified, by payment date)", month), button("Export month", () => safely(() => {
      const [y, m] = month.value.split("-").map(Number);
      // Look back a week so payments started last month but paid this month are included.
      const from = new Date(Date.UTC(y, m - 1, -6)).toISOString().slice(0, 10);
      return exportRows("payments", { from, to: `${month.value}-${new Date(y, m, 0).getDate()}` }, `report-${month.value}.csv`, t => net(t) > 0 && paidOn(t).startsWith(month.value));
    }))]);
  refresh = async () => {
    const [s] = await Promise.all([api({ action: "stats" }), e.load(), p.load()]);
    overview.textContent = `Net verified revenue: ${naira(s.total)}\nToday: ${naira(s.today)}\nThis month: ${naira(s.month)}\nRefunds: ${naira(s.refunds)}\nSuccessful: ${s.successful} · Refunded: ${s.refunded} · Part refunded: ${s.partial}\nPending: ${s.pending} · Failed: ${s.failed} · Abandoned: ${s.abandoned} · All: ${s.count}\nEnquiries: ${s.enquiries} · New: ${s.newEnquiries}`;
  };
  root.replaceChildren(h("h2", { textContent: "Overview" }), overview, button("Refresh data", () => safely(refresh)), msg, e.el, p.el);
  await safely(refresh);
}
onAuthStateChanged(auth, u => u ? render().catch(() => root.replaceChildren()) : root.replaceChildren());
