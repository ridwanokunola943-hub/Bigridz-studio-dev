import { ref, get } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js";
import { db, SERVICES, loadServices, h, safeImage } from "./firebase.js";
import { contact } from "./site.js";

document.head.append(h("style", { textContent: `
dialog{margin:auto;width:min(92vw,420px);max-height:88vh;border:0;border-radius:22px;padding:22px;background:var(--bg);color:var(--ink)}
dialog::backdrop{background:#000a}
dialog input,dialog select,dialog textarea{width:100%;margin:5px 0;padding:12px;font:inherit;font-size:16px;border:1px solid var(--line);border-radius:12px;background:var(--bg);color:var(--ink)}
.btn{display:inline-block;margin:8px 8px 0 0;padding:10px 16px;border:1.5px solid var(--ink);border-radius:40px;background:var(--ink);color:var(--on-ink);font:600 13px "Noto Sans",sans-serif;cursor:pointer}
.btn.alt{background:none;color:var(--ink)}.btn:disabled{opacity:.5}
.card{border:1px solid var(--line);border-radius:16px;padding:14px;margin-bottom:10px}
.card img{width:100%;border-radius:10px}` }));

const box = h("dialog");
document.body.append(box);
function open(title, ...kids) {
  box.replaceChildren(h("button", { className: "btn alt", textContent: "Close", onclick: () => box.close() }), h("h2", { textContent: title }), ...kids);
  if (!box.open) box.showModal();
}
async function api(path, body) {
  const r = await fetch(path, body && { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Something went wrong. Please try again.");
  return j;
}
const field = (name, label, type = "text", required = true, max = 120) =>
  h(type === "area" ? "textarea" : "input", { name, placeholder: label + (required ? "" : " (optional)"), ariaLabel: label, required, maxLength: max, ...(type !== "area" && { type }) });

function send(form, button, note, path, done) {
  form.onsubmit = async e => {
    e.preventDefault();
    button.disabled = true;
    note.textContent = "Please wait…";
    try { done(await api(path, Object.fromEntries(new FormData(form)))); }
    catch (err) { note.textContent = err.message; button.disabled = false; }
  };
}

function enquiry(service = "") {
  const pick = h("select", { name: "service", required: true, ariaLabel: "Service" }, h("option", { value: "", textContent: "Select a service" }), ...SERVICES.filter(s => s.available).map(s => h("option", { textContent: s.name })));
  pick.value = service;
  const trap = h("input", { name: "company_site", tabIndex: -1, autocomplete: "off" });
  trap.style.cssText = "position:absolute;left:-9999px";
  const note = h("p", { role: "status" }), button = h("button", { className: "btn", textContent: "Send enquiry" });
  const form = h("form", {}, field("name","Full name"), field("email","Email","email"), field("phone","Phone number","tel",true,30), field("business","Business name","text",false), pick, field("budget","Budget","text",false), field("message","Project description","area",true,2000), field("extra","Additional information","area",false,1000), trap, button, note);
  send(form, button, note, "/api/enquiry", ({ reference }) => {
    const d = Object.fromEntries(new FormData(form));
    const text = `Hello Bigridz Studio,\n\nReference: ${reference}\nName: ${d.name}\nEmail: ${d.email}\nPhone: ${d.phone}\nService: ${d.service}\n\nMessage:\n${d.message}`;
    open("Enquiry received", h("p", { textContent: "Your reference is " + reference }), h("a", { className: "btn", href: "https://wa.me/" + contact.whatsapp + "?text=" + encodeURIComponent(text), target: "_blank", rel: "noopener noreferrer", textContent: "Continue on WhatsApp" }));
  });
  open("Start a project", form);
}

function pay() {
  const pick = h("select", { name: "service", ariaLabel: "Payment for" }, h("option", { value: "", textContent: "Other payment" }), ...SERVICES.filter(s => s.available).map(s => h("option", { value: s.id, textContent: s.name })));
  const amount = h("input", { name: "amount", type: "number", min: 100, max: 10000000, step: "0.01", required: true, placeholder: "Amount (₦)", ariaLabel: "Amount in naira" });
  pick.onchange = () => {
    const item = SERVICES.find(s => s.id === pick.value), price = item?.mode === "fixed" ? item.price : "";
    amount.readOnly = !!price;
    amount.value = price || "";
  };
  const note = h("p", { role: "status" }), button = h("button", { className: "btn", textContent: "Continue to Paystack" });
  const form = h("form", {}, field("email","Email","email"), pick, amount, button, note);
  send(form, button, note, "/api/pay", j => location.assign(j.url));
  open("Pay online", form);
}

async function projects() {
  open("My projects", h("p", { textContent: "Loading…" }));
  try {
    const list = Object.values((await get(ref(db, "public/projects"))).val() || {}).filter(p => /^https:\/\//.test(p.url));
    if (!list.length) return open("My projects", h("p", { textContent: "No projects published yet." }));
    open("My projects", ...list.map(p => h("div", { className: "card" },
      ...(safeImage(p.image) ? [h("img", { src: p.image, alt: p.name + " preview", loading: "lazy" })] : []),
      h("b", { textContent: p.name }), h("p", { textContent: p.text || "" }), h("small", { textContent: [p.features, p.tech].filter(Boolean).join(" · ") }),
      h("div", {}, h("a", { className: "btn", href: p.url, target: "_blank", rel: "noopener noreferrer", textContent: "Visit Project" })))));
  } catch { open("My projects", h("p", { textContent: "Projects could not load. Please try again." })); }
}

const on = (sel, fn) => document.querySelectorAll(sel).forEach(a => a.addEventListener("click", e => { e.preventDefault(); fn(); }));
on('[data-link="start"]', () => enquiry());
on('[data-link="pay"]', pay);
on('[data-link="projects"]', projects);

const panel = document.querySelector("a.svc:not([data-link])")?.parentElement;
const draw = () => panel?.replaceChildren(...SERVICES.filter(s => s.available).map(s => h("div", { className: "card" },
  h("b", { textContent: s.name }), h("p", { textContent: s.text }),
  h("strong", { textContent: s.mode === "request" ? "Price on request" : (s.mode === "from" ? "From ₦" : "₦") + Number(s.price).toLocaleString() }),
  h("div", {}, h("button", { className: "btn", textContent: "Get Started", onclick: () => enquiry(s.name) }),
    h("button", { className: "btn alt", textContent: "Request This Service", onclick: () => enquiry(s.name) })))));
draw();
loadServices().then(draw).catch(() => {});

document.querySelector("footer")?.append(h("div", { textContent: "Created by BIGRIDZ STUDIO" }));

const reference = new URLSearchParams(location.search).get("reference");
if (reference) {
  open("Checking payment…");
  api("/api/pay?reference=" + encodeURIComponent(reference))
    .then(({ status }) => open(status === "paid" ? "Payment successful" : "Payment not confirmed", h("p", { textContent: `Status: ${status}. Reference: ${reference}` })))
    .catch(() => open("Could not check payment", h("p", { textContent: "Keep this reference: " + reference })));
}
