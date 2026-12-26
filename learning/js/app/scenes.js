/* The story of a chapter: a short drawn scene at the start of every second or third lesson, played like a film by the voice.
   The same people, one step further; the scene ends with a question and the lesson answers it. Texts: explain/scenes/<page>.json
   (made with the chapter-story skill): { case, scenes: [{ at: id of the heading, before: 1 = in front of it, title, head, lines }] } */
import { V, esc } from "lab/core";
import { shared } from "lab/voice-state";

export const scenesOf = (slug) => fetch(`explain/scenes/${slug}.json?v=${V}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
let engine = null; const film = () => (engine = engine || new Promise((ok, no) => { if (window.LabFilm) return ok(); const s = document.createElement("script"); s.src = `js/extra/film.js?v=${V}`; s.onload = ok; s.onerror = () => { engine = null; no(); }; document.head.append(s); }));
const words = (l) => l.replace(/\{[^}]*\}/g, "").replace(/\s+/g, " ").trim();
const idle = (el) => { el.querySelector(".fl-who").hidden = true; el.querySelector(".fl-say").textContent = `Scene ${el.act.n + 1} · ${el.act.title}`; };
const NIGHT = /^\S+ night/;

/** Put the cards into the page, before the lessons are cut. at(id) → the heading */
export const placeScenes = (prose, data) => {
  if (!data) return; const heads = [...prose.querySelectorAll("h2, h3")], seen = {};
  const byId = new Map(heads.map((h) => { const n = seen[h.id] = (seen[h.id] || 0) + 1; return [h.id + (n > 1 ? "~" + n : ""), h]; }));
  data.scenes.forEach((s, n) => {
    let h = s.at ? byId.get(s.at) : prose.firstElementChild; while (h && h.parentElement !== prose) h = h.parentElement; if (!h) return;
    const el = document.createElement("aside"); el.className = "act"; el.setAttribute("aria-label", `Scene ${n + 1}: ${s.title}`);
    const lines = s.lines.map((l) => { const m = l.match(/^(-|[A-Z][A-Za-z ]*:)\s*(.*)$/); return { by: m[1] === "-" ? "" : m[1].slice(0, -1), t: words(m[2]) }; });
    el.innerHTML = `<div class="act-pic fl-stage${NIGHT.test(s.head) ? " night" : ""}"><svg class="fl-svg" viewBox="0 0 640 400" aria-hidden="true"></svg><i class="fl-light"></i></div><p class="act-cap" aria-hidden="true"><b class="fl-who" hidden></b> <span class="fl-say"></span></p>
      <div class="act-text"><header><small>🎬 Scene ${n + 1} of ${data.scenes.length}</small><b>${esc(s.title)}</b><button type="button" class="act-play" title="Play this scene" aria-label="Play this scene">▶</button></header>${lines.map((l, k) => `<p data-k="${k}">${l.by ? `<b>${esc(l.by)}</b> ` : ""}<span>${esc(l.t)}</span></p>`).join("")}</div>`;
    el.act = { ...s, n, lines, of: data.scenes.length };
    const ready = () => (el.stage = el.stage || film().then(() => { const st = LabFilm.inPage(el, s.head, s.lines); st.show(0); idle(el); st.quiet(); return st; }));
    const see = new IntersectionObserver((l) => { if (l.some((x) => x.isIntersecting)) { see.disconnect(); ready().catch(() => { el.stage = null; }); } }, { rootMargin: "700px" }); see.observe(el);
    el.play = (k) => ready().then((st) => st.show(k)).catch(() => { el.stage = null; });
    el.querySelector(".act-play").addEventListener("click", () => { const r = document.createRange(); r.selectNodeContents(el.querySelector("[data-k='0'] span")); LabReader.from(r); });
    if (s.before) h.before(el); else if (s.at) h.after(el); else h.before(el);
  });
};
let last = null, end = 0;
const rest = () => { if (last && last.stage) last.stage.then((st) => st.quiet()); if (last) idle(last); last = null; };
// While the voice plays a line: the person speaks on the stage. → what must be on the screen
shared.actAt = (it) => {
  clearTimeout(end); if (it.act == null) { if (last) end = setTimeout(rest, 900); return null; }
  const el = it.el.closest(".act"); if (last && last !== el) rest(); last = el; if (el.now !== it.act || !it.again) el.play(it.act); el.now = it.act;
  return () => { const top = el.getBoundingClientRect().top, bottom = el.querySelector(".act-cap").getBoundingClientRect().bottom; return { top, bottom, height: bottom - top }; };
};
shared.actQuiet = () => { if (last && last.stage) last.stage.then((st) => st.quiet()); };
