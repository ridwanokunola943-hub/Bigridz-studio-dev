// Edit your links here
const LINKS = {
  start: "https://wa.me/2348117117945?text=Hello%2C%20I%20want%20to%20start%20a%20project",
  portfolio: "https://bigridzstudio-portfolio.vercel.app",
  services: "",
  pay: "",
  whatsapp: "https://wa.me/2348117117945",
  email: "mailto:bigridzstudiodev@gmail.com",
  projects: ""
};
document.querySelectorAll("[data-link]").forEach(a => {
  const url = LINKS[a.dataset.link];
  a.href = url || "#";
  if (!url) a.addEventListener("click", e => e.preventDefault());
  else if (url.startsWith("http")) { a.target = "_blank";
    a.rel = "noopener"; }
});
const cta = document.querySelector(".cta");
cta.addEventListener("click", () => {
  cta.classList.remove("pop");
  void cta.offsetWidth;
  cta.classList.add("pop");
});