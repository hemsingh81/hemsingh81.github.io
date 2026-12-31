/* Small tools and page parts that every other file uses */
import { TRACKS, SHELVES, MOVED } from "lab/courses";

export const V = "20261554a";
export const label = { done: "Done", progress: "In progress", planned: "Planned" };
export const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const icon = (id) => `<svg width="18" height="18" class="ic" aria-hidden="true"><use href="/assets/img/icons.svg?v=${V}#${id}"/></svg>`;
export const script = (src) => new Promise((ok, no) => { const s = document.createElement("script"); s.src = `${src}?v=${V}`; s.onload = ok; s.onerror = no; document.head.append(s); });
export const kebab = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

// Index every topic by slug
export const bySlug = new Map();
TRACKS.forEach((t) => t.topics.forEach((x) => {
  x.slug = x.md || kebab(x.title);
  x.track = t;
  bySlug.set(x.slug, x);
}));
export const all = [...bySlug.values()];

// Each track has one of the eight soft colours, in the order of the menu, so neighbours always differ (css/colours.css)
SHELVES.flatMap((sh) => TRACKS.filter((t) => t.shelf === sh.id)).forEach((t, i) => { t.tone = "t-" + (i % 8); });

/* ---------- Your reading progress (kept in this browser only) ---------- */
// A page has a new name (MOVED in courses.js): your marks, places and cards move along
try { Object.keys(localStorage).filter((k) => k.startsWith("lab-")).forEach((k) => {
  const was = localStorage.getItem(k), now = Object.entries(MOVED).filter(([a]) => !a.includes("/")).reduce((s, [a, b]) => s.replaceAll(`"${a}"`, `"${b}"`).replaceAll(`"${a}~`, `"${b}~`), was);
  if (now !== was) localStorage.setItem(k, now);
}); } catch (e) { /* private mode */ }
export const store = {
  get: (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
};

export const tree = document.getElementById("tree");
export const detail = document.getElementById("detail");
export const q = document.getElementById("q");
export const empty = document.getElementById("empty");
export const body = document.body;
// For the keyboard: past the menu, straight to the text. A button and not a link, because the address is the open page
document.querySelector(".skip-to").addEventListener("click", () => detail.focus());
export const sideBtn = document.querySelector(".side-btn");
// On a small screen, and in the focus view, the menu slides in over the page (side-open).
// On a wide screen it stands beside the page, and ☰ hides it until you show it again (side-off)
const small = matchMedia("(max-width: 860px)");
const slides = () => small.matches || body.classList.contains("focus");
const tellSide = () => {
  const open = slides() ? body.classList.contains("side-open") : !body.classList.contains("side-off");
  sideBtn.setAttribute("aria-expanded", open);
  sideBtn.title = open ? "Hide the menu" : "Show the menu"; sideBtn.setAttribute("aria-label", sideBtn.title);
};
export const setSide = (open) => { body.classList.toggle("side-open", open && slides()); tellSide(); };
export const showMenu = (on) => {
  if (slides()) { setSide(on); return; }
  body.classList.toggle("side-off", !on); store.set("lab-side-off", on ? 0 : 1); tellSide();
};
export const menuShown = () => sideBtn.getAttribute("aria-expanded") === "true";
if (store.get("lab-side-off", 0)) body.classList.add("side-off");
small.addEventListener("change", () => setSide(false)); tellSide();

/* ---------- Right panel ---------- */
export const status = (s) => `<span class="status ${s}">${label[s]}</span>`;

export const share = (n, d) => (d ? Math.round((n / d) * 100) : 0);
export const notes = all.filter((x) => x.md);
export const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const shortHead = (h) => { const m = h.match(/^(Q\d+)\./); return m ? m[1] : (h.length > 34 ? h.slice(0, 32) + "…" : h); };
/* ---------- The CV chapters are locked: notes/cv.lock holds them encrypted (assets/lock-cv.mjs makes it) ---------- */
export const isCv = (x) => x.md.startsWith("cv-");
export const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
