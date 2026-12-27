import { initializeAuth, browserSessionPersistence, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { ref, get, set, update, push } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js";
import { app, db, SERVICES, h, safeImage } from "./firebase.js";

export const auth = initializeAuth(app, { persistence: browserSessionPersistence }), $ = id => document.getElementById(id);
const val = async p => (await get(ref(db, p))).val() || {};
const say = t => $("msg").textContent = t;
const act = fn => async e => { e?.preventDefault(); try { await fn(); } catch (err) { if (err.message !== "bad image") say("That did not save. Check your connection and permissions."); } };

$("login").onsubmit = e => { e.preventDefault(); say("Signing in…"); signInWithEmailAndPassword(auth, $("em").value, $("pw").value).then(() => $("pw").value = "").catch(() => say("Login failed.")); };
onAuthStateChanged(auth, u => { $("login").hidden = !!u; if (u) show(); else $("main").replaceChildren(); });

const shrink = async file => {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size > 8e6) { say("Use a JPG, PNG or WebP image under 8 MB."); throw new Error("bad image"); }
  const img = await createImageBitmap(file), k = Math.min(1, 800 / img.width);
  const c = h("canvas", { width: img.width * k, height: img.height * k });
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", .75);
};

function projectForm(id, p, published) {
  const input = (k, ph, req = false) => h("input", { name: k, placeholder: ph, value: p[k] || "", required: req });
  const file = h("input", { type: "file", accept: "image/*" }), live = h("input", { type: "checkbox", checked: published });
  const drop = h("input", { type: "checkbox" });
  const f = h("form", {}, input("name","Name",true), input("url","https:// live link",true), input("text","Description"), input("features","Main features"), input("tech","Technologies"),
    ...(safeImage(p.image) ? [h("img", { src: p.image, alt: "" }), h("label", {}, drop, " Remove image")] : []), file, h("label", {}, live, " Published"), h("button", { textContent: id ? "Save" : "Add project" }));
  const key = id || push(ref(db, "drafts/projects")).key;
  f.onsubmit = act(async () => {
    const d = Object.fromEntries(new FormData(f));
    if (!/^https:\/\//.test(d.url)) return say("The link must start with https://");
    d.image = file.files[0] ? await shrink(file.files[0]) : (drop.checked ? "" : p.image || "");
    await update(ref(db), { ["public/projects/" + key]: live.checked ? d : null, ["drafts/projects/" + key]: live.checked ? null : d });
    await show();
  });
  if (id) f.append(h("button", { type: "button", textContent: "Delete", onclick: act(async () => {
    if (!confirm("Delete this project?")) return;
    await update(ref(db), { ["public/projects/" + key]: null, ["drafts/projects/" + key]: null });
    await show();
  }) }));
  return h("div", {}, f, h("hr"));
}

async function show() {
  say("Loading…");
  let data;
  try { data = await Promise.all(["public/projects","drafts/projects"].map(val)); }
  catch { await signOut(auth); return say("This account is not authorised, or data could not load."); }
  const [live, drafts] = data;
  const out = [h("button", { textContent: "Log out", onclick: () => signOut(auth) })];
  out.push(h("h2", { textContent: "Projects" }), ...Object.entries(live).map(([id, p]) => projectForm(id, p, true)), ...Object.entries(drafts).map(([id, p]) => projectForm(id, p, false)), projectForm(null, {}, true));
  $("main").replaceChildren(...out);
  say("");
}
