/* "What this code does": under a block of code, step by step, with its lines lit. The same texts are read aloud (page-script.js).
   explain/code/<page>.json, written with the code-talk skill: { hash of the code: { i: what it is for, s: [[from, to, text], …], r: result, q: [question, answer] } }.
   The key is made from the code itself, so a changed block has no explanation and never a wrong one */
import { V } from "lab/core";
import { shared } from "lab/voice-state";

export const codeTalksOf = (slug) => fetch(`explain/code/${slug}.json?v=${V}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const hash = (t) => { let h = 0x811c9dc5; for (const c of t.replace(/\s+/g, "")) for (let k = 0; k < c.length; k++) h = Math.imul(h ^ (c.charCodeAt(k) & 255), 0x01000193) >>> 0; return h.toString(16).padStart(8, "0"); };
const I = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const BACK = I("m15 5-7 7 7 7"), ON = I("m9 5 7 7-7 7"), SHUT = I("M6 6l12 12M18 6 6 18"), EAR = I("M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15 9a4 4 0 0 1 0 6");
let open = null;
// The card stays at the bottom only while its code is on the screen
const near = new IntersectionObserver((l) => l.forEach((e) => e.target.walk.el.classList.toggle("near", e.isIntersecting)));

class Walk {
  constructor(pre, d) {
    this.pre = pre; this.d = d; this.k = -1; pre.walk = this; pre.classList.add("has-walk");
    this.steps = [{ t: d.i }, ...d.s.map(([a, b, t]) => ({ a, b, t })), { t: d.r }, ...(d.q ? [{ t: d.q[0], q: true }] : [])];
    this.el = document.createElement("div"); this.el.className = "cw"; this.el.innerHTML = `<button type="button" class="cw-open" data-c="0">💡 What does this code do?</button>`; pre.after(this.el); near.observe(pre);
    this.el.addEventListener("click", (e) => { const b = e.target.closest("[data-c]"); if (!b) return; const c = b.dataset.c; if (c === "x") this.close(); else if (c === "a") { this.told = true; this.draw(); } else if (c === "ear") LabReader.explain(pre); else this.go(c === "0" ? 0 : this.k + +c, true); });
  }
  go(k, look) {
    if (open && open !== this) open.close(); open = this; this.k = Math.max(0, Math.min(this.steps.length - 1, k)); this.told = false; this.draw(); this.light();
    if (look && this.steps[this.k].a) this.show();
  }
  draw() {
    const s = this.steps[this.k], n = this.steps.length;
    this.el.classList.add("on"); this.el.innerHTML = `<p aria-live="polite">${s.a ? `<b>${s.a === s.b ? "Line" : "Lines"} ${s.a}${s.b > s.a ? "–" + s.b : ""}</b>` : s.q ? "<b>Your turn</b>" : this.k ? "<b>In the end</b>" : "<b>The idea</b>"}<span></span>${s.q ? (this.told ? `<em></em>` : `<button type="button" class="cw-a" data-c="a">Show the answer</button>`) : ""}</p>
      <div><button type="button" data-c="-1" title="One step back"${this.k ? "" : " disabled"}>${BACK}</button><i>${this.k + 1} / ${n}</i><button type="button" data-c="1" title="Next step"${this.k < n - 1 ? "" : " disabled"}>${ON}</button>${window.LabReader ? `<button type="button" data-c="ear" title="Listen to it">${EAR}</button>` : ""}<button type="button" data-c="x" title="Close">${SHUT}</button></div>`;
    this.el.querySelector("span").textContent = s.t; if (s.q && this.told) this.el.querySelector("em").textContent = this.d.q[1];
    this.el.querySelectorAll("button[title]").forEach((b) => b.setAttribute("aria-label", b.title));
  }
  line() { const c = this.pre.querySelector("code"), st = getComputedStyle(c); return { h: parseFloat(st.lineHeight), top: c.offsetTop + parseFloat(st.paddingTop) }; }
  light() {
    const s = this.steps[this.k]; let b = this.pre.querySelector(".cw-lit"); this.pre.classList.toggle("dimmed", !!(s && s.a)); if (!s || !s.a) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement("div"); b.className = "cw-lit"; b.setAttribute("aria-hidden", "true"); this.pre.append(b); }
    const { h, top } = this.line(); b.style.cssText = `top:${top + (s.a - 1) * h}px;height:${(s.b - s.a + 1) * h}px;width:${this.pre.scrollWidth}px`;
  }
  rect() { const s = this.steps[this.k], r = this.pre.getBoundingClientRect(); if (!s || !s.a) return r; const { h, top } = this.line(), y = r.top + top + (s.a - 1) * h; return new DOMRect(r.left, y, r.width, (s.b - s.a + 1) * h); }
  show() { const d = document.getElementById("detail"), r = this.rect(), b = d.getBoundingClientRect(); if (r.top < b.top + 80 || r.bottom > b.bottom - 150) d.scrollBy({ top: r.top - b.top - Math.max(90, (b.height - r.height) * 0.35), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }
  close() { this.k = -1; this.light(); this.pre.classList.remove("dimmed"); this.el.classList.remove("on"); this.el.innerHTML = `<button type="button" class="cw-open" data-c="0">💡 What does this code do?</button>`; if (open === this) open = null; }
}
export const placeCode = (prose, data) => {
  open = null; if (!data) return;
  prose.querySelectorAll("pre > code").forEach((c) => { const d = !c.classList.contains("language-mermaid") && data[hash(c.textContent)]; if (d) new Walk(c.parentElement, d); });
};
// The voice: which step comes with this sentence. Gives the place that must be on the screen, or null when the sentence isn't about code
let spoken = null;
shared.codeAt = (it) => {
  const w = it && it.code != null && it.el.walk; if (!w) { if (spoken) { spoken.close(); spoken = null; } return null; }
  if (w !== spoken || w.k !== it.code) w.go(it.code); if (it.told && !w.told) { w.told = true; w.draw(); } spoken = w; return () => w.rect();
};
