import { ref, get } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-database.js";
import { db, safeImage } from "./firebase.js";

const rows = [1,2,3,4,5,6,7].flatMap(n => [["row"+n, `Menu ${n} label`, `ul>li:nth-child(${n}) b`], ["note"+n, `Menu ${n} note`, `ul>li:nth-child(${n}) summary small, ul>li:nth-child(${n}) a>span small`]]);
export const FIELDS = [["heading","Heading","h1"],["tagline","Tagline","h2"],["status","Status button",".status"],["cta","Main button",".cta strong"],["ctaNote","Main button note",".cta small"],...rows,["about","About me","ul>li:last-child .panel p"],["footer","Footer / copyright","footer"]];
export const COLORS = { bg: "#eeeae2", ink: "#15130f", blue: "#3140cc", red: "#d35339" };
export const FONTS = ["Noto Sans","Inter","Poppins","Playfair Display"];
export const contact = { whatsapp: "2348117117945" };

function apply(s) {
  for (const [key, , sel] of FIELDS) {
    const el = document.querySelector(sel);
    if (el && s[key]) (key === "footer" ? el.firstChild : el).textContent = s[key];
  }
  const link = (name, href) => document.querySelectorAll(`[data-link="${name}"]`).forEach(a => a.href = href);
  if (/^\d{10,15}$/.test(s.whatsapp)) { contact.whatsapp = s.whatsapp; link("whatsapp", "https://wa.me/" + s.whatsapp); }
  if (/^[^\s@?&]+@[^\s@?&]+\.\w+$/.test(s.email)) { link("email", "mailto:" + s.email); document.querySelector('[data-link="email"] span').textContent = s.email; }
  if (/^https:\/\//.test(s.portfolio)) link("portfolio", s.portfolio);
  if (s.title) document.title = s.title;
  if (s.description) document.head.append(Object.assign(document.createElement("meta"), { name: "description", content: s.description }));
  for (const [key, sel] of [["logo", ".avatar img"], ["photo", ".photo"]]) {
    const img = document.querySelector(sel);
    if (img && safeImage(s[key])) { img.src = s[key]; img.alt = s[key + "Alt"] || ""; }
  }
  const vars = Object.keys(COLORS).filter(k => /^#[0-9a-f]{6}$/i.test(s[k])).map(k => `--${k}:${s[k]}`).join(";");
  let css = vars && `@media (prefers-color-scheme:light){:root{${vars}}}`;
  if (FONTS.includes(s.font) && s.font !== "Noto Sans") {
    document.head.append(Object.assign(document.createElement("link"), { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=" + s.font.replaceAll(" ", "+") }));
    css += `body{font-family:"${s.font}",sans-serif}`;
  }
  if (css) document.head.append(Object.assign(document.createElement("style"), { textContent: css }));
  if (s.announcement) document.querySelector("main").prepend(Object.assign(document.createElement("p"), { textContent: s.announcement, style: "position:relative;padding:10px;margin-bottom:14px;border:1.5px solid var(--ink);border-radius:12px;background:var(--bg)" }));
}

if (document.querySelector(".cta")) {
  if (location.search === "?preview") apply(JSON.parse(sessionStorage.getItem("preview") || "{}"));
  else get(ref(db, "public/site")).then(v => apply(v.val() || {})).catch(() => {});
}
