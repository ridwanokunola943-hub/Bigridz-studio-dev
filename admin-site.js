import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { ref, get, set, push, remove } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js";
import { db, SERVICES, loadServices, h } from "./firebase.js";
import { auth } from "./admin.js";
import { FIELDS, COLORS, FONTS } from "./site.js";

const root = h("section");
document.body.append(root);
const val = async p => (await get(ref(db, p))).val();
const msg = h("p", { role: "status" });
const act = fn => async () => { try { msg.textContent = "Working…"; await fn(); } catch (e) { msg.textContent = e.message || "Failed."; } };
const button = (text, fn) => h("button", { type: "button", textContent: text, onclick: act(fn) });
const section = (title, ...kids) => h("details", {}, h("summary", { textContent: title }), ...kids);

async function upload(file) {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 5e6) throw new Error("Use a JPG, PNG or WebP under 5 MB.");
  const r = await fetch("/api/sign", { method: "POST", headers: { Authorization: "Bearer " + await auth.currentUser.getIdToken() } });
  const s = await r.json();
  if (!r.ok) throw new Error(s.error);
  const form = new FormData();
  for (const [k, v] of Object.entries(s.fields)) form.append(k, v);
  form.append("file", file);
  const j = await (await fetch(s.url, { method: "POST", body: form })).json();
  if (!j.secure_url) throw new Error("Upload refused.");
  return j.secure_url;
}

async function render() {
  const [live, draft, history] = await Promise.all(["public/site", "drafts/site", "drafts/history"].map(val));
  const page = new DOMParser().parseFromString(await (await fetch("index.html")).text(), "text/html");
  const data = { ...live, ...draft }, inputs = {};
  const input = (key, label, value, type = "text") => {
    inputs[key] = h(type === "area" ? "textarea" : "input", { ...(type !== "area" && { type }), value, maxLength: 1000 });
    return h("label", {}, label, inputs[key]);
  };
  const text = FIELDS.map(([k, label, sel]) => input(k, label, data[k] || page.querySelector(sel)?.textContent || "", k === "about" ? "area" : "text"));
  const info = [["whatsapp","WhatsApp (e.g. 2348117117945)"],["email","Email"],["portfolio","Portfolio link"],["title","SEO title"],["description","SEO description"],["announcement","Announcement (blank = none)"]].map(([k, l]) => input(k, l, data[k] || ""));
  const images = [["logo","Logo / profile picture"],["photo","About me photo"]].flatMap(([k, label]) => {
    const url = input(k, label + " URL", data[k] || "", "url");
    const preview = h("img", { src: data[k] || "", alt: "", width: 120 });
    const file = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp", onchange: () => act(async () => { inputs[k].value = preview.src = await upload(file.files[0]); msg.textContent = "Uploaded. Publish to show it."; })() });
    return [url, preview, file, input(k + "Alt", "Image description", data[k + "Alt"] || "")];
  });
  const look = Object.entries(COLORS).map(([k, d]) => input(k, k + " colour (light mode)", data[k] || d, "color"));
  const font = h("select", {}, ...FONTS.map(f => h("option", { textContent: f })));
  font.value = data.font || FONTS[0];
  const collect = () => {
    const out = { font: font.value };
    for (const [k, el] of Object.entries(inputs)) if (el.value.trim() && el.value !== COLORS[k]) out[k] = el.value.trim();
    return out;
  };
  const publish = async () => {
    if (!confirm("Publish these changes?")) return;
    if (live) await set(push(ref(db, "drafts/history")), { site: live, by: auth.currentUser.email, at: Date.now() });
    await set(ref(db, "public/site"), collect());
    await set(ref(db, "drafts/site"), collect());
    await render(); msg.textContent = "Published.";
  };
  const versions = Object.values(history || {}).reverse().slice(0, 10).map(v => button(`Restore ${new Date(v.at).toLocaleString()} (${v.by})`, async () => {
    await set(ref(db, "drafts/site"), v.site); await render(); msg.textContent = "Restored as a draft. Preview, then publish.";
  }));

  await loadServices();
  const list = SERVICES.map(s => ({ ...s }));
  const box = h("div");
  const draw = () => box.replaceChildren(...list.map((s, i) => {
    const bind = (key, el) => { el.value = s[key]; el.oninput = () => s[key] = key === "price" ? Number(el.value) : el.value; return h("label", {}, key, el); };
    const on = h("input", { type: "checkbox", checked: s.available, onchange: () => s.available = on.checked });
    return section(s.name || "New service", bind("name", h("input")), bind("text", h("textarea")),
      bind("mode", h("select", {}, ...["request","fixed","from"].map(m => h("option", { textContent: m })))),
      bind("price", h("input", { type: "number", min: 0 })), h("label", {}, on, " Available"),
      button("Move up", () => { if (i) [list[i - 1], list[i]] = [s, list[i - 1]]; draw(); msg.textContent = ""; }),
      button("Delete", () => { if (confirm("Delete this service?")) list.splice(i, 1); draw(); msg.textContent = ""; }));
  }));
  draw();
  const saveServices = async () => {
    if (!list.length || list.some(s => !s.name.trim() || (s.mode !== "request" && !(s.price >= 100 && s.price <= 1e7)))) throw new Error("Every service needs a name. Priced ones need ₦100 to ₦10,000,000.");
    await set(ref(db, "public/services"), Object.fromEntries(list.map(({ id, ...s }, order) => [id, { ...s, order }])));
    msg.textContent = "Services published.";
  };

  root.replaceChildren(h("h2", { textContent: "Website editor" }), section("Text", ...text), section("Contacts and SEO", ...info), section("Pictures", ...images), section("Colours and font", ...look, font),
    button("Save draft", async () => { await set(ref(db, "drafts/site"), collect()); msg.textContent = "Draft saved."; }),
    button("Preview", () => { sessionStorage.setItem("preview", JSON.stringify(collect())); window.open("index.html?preview"); msg.textContent = ""; }),
    button("Publish", publish),
    button("Unpublish (show original page)", async () => { if (confirm("Show the original page?")) { await remove(ref(db, "public/site")); await render(); } }),
    section("Previous versions", ...versions),
    h("h2", { textContent: "Services and pricing" }), box,
    button("Add service", () => { list.push({ id: "s" + Date.now(), name: "", text: "", mode: "request", price: 0, available: true }); draw(); msg.textContent = ""; }),
    button("Publish services", saveServices), msg);
}
onAuthStateChanged(auth, u => u ? render().catch(() => root.replaceChildren()) : root.replaceChildren());
