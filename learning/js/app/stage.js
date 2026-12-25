/* Moving pictures: a small 3D stage inside the chapter that shows a request, a response,
   the app server, the database and so on, while the text is read aloud. The scenes are data (explain/stage/<page>.json).
   All other chapters: a drawing (mermaid) that shows a system becomes a moving picture by itself (drawing-parse.js, autoStage below).
   A sentence that is a cue starts its step; while the voice is in that part of the page, the stage stays at the top of the window.
   Without the voice: the buttons go step by step. The 3D part (stage-3d.js) is loaded only when a stage comes near */
import { V, detail } from "lab/core";
import { shared } from "lab/voice-state";
import { cfg, save } from "lab/voice-settings";
import { movePoint, watchDrawing } from "lab/drawing-move";

const PAGES = ["arch-story"], files = new Map();
export const stagesOf = (slug) => { if (!PAGES.includes(slug)) return null; if (!files.has(slug)) files.set(slug, fetch(`explain/stage/${slug}.json?v=${V}`).then((r) => (r.ok ? r.json() : null)).catch(() => { files.delete(slug); return null; })); return files.get(slug); };
const flat = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const I = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">${d}</svg>`;
const ICON = { play: I('<path d="M7 4.5v15l12-7.500z" fill="currentColor"/>'), pause: I('<path d="M7 5h3.500v14H7zM13.500 5H17v14h-3.500z" fill="currentColor"/>'), back: I('<path d="m15 5-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'), on: I('<path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'), voice: I('<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="currentColor"/><path d="M15 9a4 4 0 0 1 0 6M17.500 6.500a7.500 7.500 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>'), full: I('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/>'), hide: I('<path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/>') };
let all = [], engine = null, held = null, last = 0, raf = 0;            // held: the stage that stays at the top while the voice is in its part
const load3d = () => (engine = engine || import("lab/stage-3d").catch(() => null));
const listening = () => !!shared.playing && shared.playing();

class Stage {
  constructor(data) {
    this.data = data; this.k = 0; this.on = false; this.auto = false; this.near = false; this.view = null;
    this.el = document.createElement("div"); this.el.className = "stage"; this.el.setAttribute("role", "group"); this.el.setAttribute("aria-label", `Moving picture: ${data.title}`);
    // In a shadow root, so that search, marks and the reading voice don't take its words for words of the chapter
    this.root = this.el.attachShadow({ mode: "open" });
    this.root.innerHTML = `<link rel="stylesheet" href="css/stage.css?v=${V}"><div class="wrap"><div class="box"><div class="names${data.auto ? " auto" : ""}" aria-hidden="true"></div></div>
      <div class="head"><b>${data.title}</b><span class="legend" aria-hidden="true"><i class="req"></i>request <i class="res"></i>response <i class="evt"></i>message <i class="file"></i>file <i class="err"></i>error</span></div>
      <div class="foot"><p class="cap" aria-live="off"></p><div class="keys"><button data-g="back" title="One step back">${ICON.back}</button><button data-g="play"></button><button data-g="on" title="Next step">${ICON.on}</button><span class="n"></span><button data-g="voice" title="Listen from this step">${ICON.voice}</button>${document.fullscreenEnabled ? `<button data-g="full" title="Large picture">${ICON.full}</button>` : ""}${data.auto ? "" : `<button data-g="hide" title="Hide the moving pictures">${ICON.hide}</button>`}</div></div></div>
      <button class="show" data-g="hide">🎬 Show the moving picture: ${data.title}</button>`;
    this.box = this.$(".box"); this.root.querySelectorAll("button[title]").forEach((b) => b.setAttribute("aria-label", b.title));
    this.root.addEventListener("click", (e) => { const b = e.target.closest("[data-g]"); if (b) this.press(b.dataset.g); });
    let x0 = null; this.box.addEventListener("pointerdown", (e) => { x0 = this.view && [e.clientX, this.view.yaw()]; if (x0) this.box.setPointerCapture(e.pointerId); });
    this.box.addEventListener("pointermove", (e) => { if (x0) { this.view.turn(x0[1] - (e.clientX - x0[0]) / 320); wake(); } }); ["pointerup", "pointercancel"].forEach((t) => this.box.addEventListener(t, () => { x0 = null; }));
    this.colours(); this.draw();
  }
  $(s) { return this.root.querySelector(s); }
  get steps() { return this.data.steps; }
  draw() {
    const run = this.running();
    this.el.classList.toggle("off", cfg.stage === false); this.$(".wrap").hidden = cfg.stage === false; this.$(".show").hidden = cfg.stage !== false;
    this.$(".cap").textContent = this.steps[this.k].cap; this.$(".n").textContent = `${this.k + 1} / ${this.steps.length}`;
    const p = this.$('[data-g="play"]'), t = run ? "Stop the movement" : "Play all the steps"; if (p.title !== t) { p.innerHTML = run ? ICON.pause : ICON.play; p.title = t; p.setAttribute("aria-label", t); }
    this.$('[data-g="back"]').disabled = !this.k; this.$('[data-g="on"]').disabled = this.k === this.steps.length - 1;
  }
  async open() {                                               // it is near the screen: get the 3D part
    if (this.view || this.busy || cfg.stage === false) return; this.busy = true; const e = await load3d(); this.busy = false;
    if (!this.el.isConnected) return;
    try { this.view = e.make(this.box, this.$(".names"), this.data); this.take(); this.colours(); this.view.show(this.k, true); this.idle = 2; wake(); } catch (x) { this.view = null; if (this.fig) flatten(this.fig, true); else this.el.hidden = true; }      // no WebGL or no connection: the chapter is complete without it
  }
  take() {                                                     // the renderer comes to this stage; the one before keeps a still picture
    if (this.view.mine()) return; const other = all.find((s) => s !== this && s.view && s.view.mine());
    if (other) { other.box.style.backgroundImage = `url(${other.view.snap()})`; }
    this.view.own(); this.box.style.backgroundImage = "";
  }
  colours() { this.el.classList.toggle("light", document.documentElement.dataset.theme === "light"); if (this.view) this.view.colour(getComputedStyle(this.$(".wrap")).getPropertyValue("--fade").trim() || "#eef3f3", document.documentElement.dataset.theme !== "light"); }
  running() { return cfg.stage !== false && (held === this ? listening() : this.auto || this.idle > 0); }
  go(k) { if (k === this.k && this.view && held === this) return; this.k = k; this.draw(); if (this.view) { this.take(); this.view.show(k); wake(); } }
  press(g) {
    if (g === "hide") { cfg.stage = cfg.stage === false; save(); all.forEach((s) => { s.auto = false; s.draw(); if (s.near) s.open(); }); return; }
    if (g === "full") return void (document.fullscreenElement ? document.exitFullscreen() : this.el.requestFullscreen()).catch(() => {});
    if (g === "voice") { if (this.fig && window.LabReader) return void LabReader.explain(this.fig); const at = this.cueAt(this.k); if (at && window.LabReader) LabReader.from(at); return; }
    if (g === "play") {
      if (held === this && listening()) { LabReader.pause(); return; }
      const was = this.running(); this.idle = 0; this.auto = !was; if (this.auto && this.k === this.steps.length - 1) this.go(0); else if (this.auto && this.view) this.view.restart();
    } else { this.auto = false; this.idle = 3; this.go(Math.max(0, Math.min(this.steps.length - 1, this.k + (g === "on" ? 1 : -1)))); }
    this.draw(); wake();
  }
  // A drawing made by itself has no cues: the names in the sentence say which way is meant. now: the part that is said at this moment
  point(els, now) {
    const d = this.data, keyOf = (e) => d.parts.get(e.closest(".node") || e) || d.actors.get(e.textContent.replace(/\s+/g, " ").trim()), msg = (e) => d.edges.find((x) => x.el != null && (x.el === e || (e.contains && x.el.contains && (x.el.contains(e) || e.contains(x.el))) || d.msgs[x.el] === e));
    const m = msg(now), key = m ? null : keyOf(now); if (m) { this.go(m.step); if (this.view) this.view.mark(null); return; }
    if (!key) return; const said = els.map(keyOf).filter(Boolean), has = (x) => x.from === key || x.to === key, other = (x) => said.includes(x.from === key ? x.to : x.from);
    const e = d.edges.filter((x) => has(x) && other(x)).sort((a, b) => (a.step < this.k) - (b.step < this.k) || a.step - b.step)[0] || (d.edges.some((x) => x.step === this.k && has(x)) ? null : d.edges.find((x) => x.from === key) || d.edges.find(has));
    if (e) this.go(e.step); if (this.view) this.view.mark(key);
  }
  cueAt(k) {
    if (this.data.auto) return this.fig;                                                   // the place in the text where the words of this step begin
    const c = this.steps[k].cue, want = flat(c); let e = this.el.nextElementSibling, best = null;
    for (; e && e.tagName !== "H2" && !best; e = e.nextElementSibling) for (const x of e.matches("p, tr, li, blockquote") ? [e] : e.querySelectorAll("p, tr, li")) if (x.matches("tr") ? flat(x.textContent).startsWith(want) : flat(x.textContent).includes(want)) { best = x; break; }
    if (!best) return null; const r = document.createRange(), w = document.createTreeWalker(best, NodeFilter.SHOW_TEXT); let n; r.selectNodeContents(best); r.collapse(true);
    if (!best.matches("tr")) { const first = c.split(" ").slice(0, 3).join(" "); while ((n = w.nextNode())) { const at = n.data.indexOf(first); if (at >= 0) { r.setStart(n, at); r.collapse(true); break; } } }
    return r;
  }
}

/* ---------- The clock: runs only while something moves on the screen ---------- */
const tick = (now) => {
  raf = 0; const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; let more = false;
  all.forEach((s) => {
    if (!s.view || !s.near || cfg.stage === false) return; const run = s.running();
    if (!run && !(s.calm > 0)) return;
    if (!s.view.mine()) { if (!run) return; s.take(); }
    s.calm = run ? 1.2 : s.calm - dt; s.time = (s.time || 0) + dt; const before = s.view.loops; s.view.frame(dt, run); more = true;
    if (s.view.loops > before && held !== s) {
      if (s.auto && s.time > 4.5) { if (s.k < s.steps.length - 1) { s.k++; s.time = 0; s.view.show(s.k); s.draw(); } else { s.auto = false; s.draw(); } }
      else if (s.idle && !--s.idle) s.draw();
    }
  });
  if (more && !document.hidden) raf = requestAnimationFrame(tick);
};
const wake = () => { all.forEach((s) => { s.calm = 1.2; }); if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };
setInterval(() => { if (held && listening() !== held.was) { held.was = listening(); held.draw(); wake(); } }, 250);
document.addEventListener("visibilitychange", () => { if (!document.hidden) wake(); });
new MutationObserver(() => { all.forEach((s) => { s.colours(); if (s.near) { s.idle = Math.max(s.idle || 0, 1); } }); wake(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
const eye = new IntersectionObserver((l) => l.forEach((x) => { const s = all.find((y) => y.el === x.target); if (!s) return; s.near = x.isIntersecting; if (s.near) { s.open(); wake(); } }), { root: detail, rootMargin: "300px 0px" });
const room = new ResizeObserver((l) => l.forEach((x) => { const s = all.find((y) => y.box === x.target); if (s && s.view && s.view.mine()) { s.view.size(); wake(); } }));

/* ---------- Into the page ---------- */
export const placeStages = (prose, data) => {
  all.forEach((s) => { eye.unobserve(s.el); room.unobserve(s.box); if (s.view) s.view.free(); }); all = []; hold(null); if (!data) return;
  const kids = [...prose.children]; let from = 0;
  data.stages.forEach((d) => { const want = flat(d.before), k = kids.findIndex((e, j) => j >= from && flat(e.textContent).startsWith(want)); if (k < 0) return; from = k; const s = new Stage(d); kids[k].before(s.el); all.push(s); eye.observe(s.el); room.observe(s.box); });
};
/* The player tells which sentence comes now. Before that, once, every sentence learns its stage and its step */
shared.stageMark = (items, textOf) => {
  all.forEach((s) => {
    if (!s.el.isConnected) return; if (s.data.auto) return; let next = s.el.nextElementSibling; while (next && next.tagName !== "H2") next = next.nextElementSibling; let k = 0, first = -1, end = -1; const at = [];
    for (let j = 0; j < items.length && k < s.steps.length; j++) {
      const it = items[j]; if (it.ex || it.kw || it.st || !(s.el.compareDocumentPosition(it.el) & 4) || (next && !(it.el.compareDocumentPosition(next) & 4))) continue;
      const row = it.el.closest("tr"), text = flat(row ? row.textContent : textOf(it));
      // A step whose words were not found doesn't hold up the ones after it. Two steps in one sentence: the second one counts
      for (let n = k; n < s.steps.length; n++) if (row ? text.startsWith(flat(s.steps[n].cue)) : text.includes(flat(s.steps[n].cue))) { at.push([j, n]); k = n + 1; if (first < 0) first = j; end = j; break; }
    }
    if (first < 0) return; let n = 0, p = 0; const stop = items[end].el.closest("tr") || items[end].el; while (end + 1 < items.length && stop.contains(items[end + 1].el) && !items[end + 1].ex) end++;
    for (let j = first; j <= end; j++) { while (p < at.length && at[p][0] <= j) n = at[p++][1]; items[j].stg = [s, n]; }
    s.found = at.length;
  });
};
const hold = (s) => { if (held === s) return; if (held) { held.el.classList.remove("held"); held.idle = 0; held.draw(); } held = s; if (s) { s.auto = false; s.idle = 0; s.el.classList.toggle("held", !s.data.auto); s.was = listening(); s.near = true; s.open(); } };
shared.stageAt = (it) => {
  const fig = it && it.el && it.el.closest(".figure.in3d"), [s, k] = (it && it.stg) || (fig ? [fig.stage] : []); if (!s || !s.el.isConnected || cfg.stage === false || it.el.closest("[hidden]")) return hold(null);
  const fresh = held !== s; hold(s); if (k != null) s.go(k); else if (fresh) { s.go(0); if (s.view) s.view.mark(null); } s.draw(); wake();
};
// How much of the window it covers now
shared.stageTop = () => (held && held.el.isConnected && !held.data.auto && !held.el.hidden && cfg.stage !== false ? held.el.offsetHeight + 8 : 0);
/* ---------- A drawing becomes a moving picture ---------- */
const CUBE = I('<path d="M12 3 4 7.500v9L12 21l8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linejoin="round"/>'), FLAT = I('<path d="M4 5h6v5H4zM14 14h6v5h-6zM7 10v6.500h7" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linejoin="round"/>');
const swap = (fig) => { const b = fig.querySelector(":scope > .swap-btn"), on = fig.classList.contains("in3d"); b.innerHTML = on ? `${FLAT}Drawing` : `${CUBE}Moving`; b.title = on ? "Show the flat drawing" : "Show the moving 3D picture"; };
const flatten = (fig, bad) => { fig.classList.remove("in3d"); if (bad) { const b = fig.querySelector(":scope > .swap-btn"); if (b) b.remove(); fig.stage.el.remove(); } else swap(fig); };
const deepen = (fig) => { const s = fig.stage; if (!s.el.isConnected) { fig.append(s.el); all.push(s); eye.observe(s.el); room.observe(s.box); } fig.classList.add("in3d"); swap(fig); };
const make3d = async (fig, div) => {
  const svg = div.querySelector("svg"), src = div.dataset.src; if (!svg || (fig.stage && !fig.stage.data.auto)) return;
  const { fromFlow, fromSequence } = await import("lab/drawing-parse"), seq = /^\s*sequenceDiagram/m.test(src), d = seq ? fromSequence(src) : /^\s*(flowchart|graph)\b/m.test(src) ? fromFlow(svg) : null; if (!d) return;
  d.auto = true; d.title = fig.dataset.name || ""; d.msgs = seq ? [...svg.querySelectorAll(".messageText")] : []; d.actors = seq ? new Map(Object.entries(d.names).map(([k, n]) => [n, k])) : new Map();
  if (fig.stage) { Object.assign(fig.stage.data, { parts: d.parts, msgs: d.msgs, edges: d.edges }); return; }                 // drawn again in other colours: only the parts are new
  const s = new Stage(d); s.fig = fig; fig.stage = s; const b = document.createElement("button"); b.type = "button"; b.className = "zoom-btn swap-btn"; b.addEventListener("click", () => { if (fig.classList.contains("in3d")) { flatten(fig); cfg.flat = true; } else { deepen(fig); cfg.flat = false; } save(); document.dispatchEvent(new Event("lab-figs")); }); fig.prepend(b);
  if (cfg.stage !== false && !cfg.flat) deepen(fig); else swap(fig);
};
export const autoStage = async (fig, div) => { await make3d(fig, div).catch(() => {}); watchDrawing(fig); };
shared.stagePoint = (fig, els, now) => { if (fig.stage && fig.classList.contains("in3d")) { fig.stage.point(els, now); return true; } movePoint(fig, els, now); };
window.LabStage = { all: () => all, held: () => held };                    // for checks from the console
