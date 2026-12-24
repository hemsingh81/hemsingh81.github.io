/* Small tools and page parts that every other file uses */
import { TRACKS } from "lab/courses";

export const V = "20261335a";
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

/* ---------- Your reading progress (kept in this browser only) ---------- */
export const store = {
  get: (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } },
};

export const tree = document.getElementById("tree");
export const detail = document.getElementById("detail");
export const q = document.getElementById("q");
export const empty = document.getElementById("empty");
export const body = document.body;
export const sideBtn = document.querySelector(".side-btn");
// On a small screen, and in the focus view, the menu slides in over the page
export const setSide = (open) => {
  body.classList.toggle("side-open", open);
  sideBtn.setAttribute("aria-expanded", open);
};

/* ---------- Right panel ---------- */
export const status = (s) => `<span class="status ${s}">${label[s]}</span>`;

export const share = (n, d) => (d ? Math.round((n / d) * 100) : 0);
export const notes = all.filter((x) => x.md);
export const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const shortHead = (h) => { const m = h.match(/^(Q\d+)\./); return m ? m[1] : (h.length > 34 ? h.slice(0, 32) + "…" : h); };
/* ---------- The CV chapters are locked: notes/cv.lock holds them encrypted (assets/lock-cv.mjs makes it) ---------- */
export const isCv = (x) => x.md.startsWith("cv-");
export const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
