/* A flat drawing (mermaid) that explains a process or a decision: a small light runs along its arrows, so that the eye sees the way.
   It runs once when the drawing comes into view, and while the voice names a part it runs on the arrows of that part. Nothing runs without a reason */
const NS = "http://www.w3.org/2000/svg", still = matchMedia("(prefers-reduced-motion: reduce)");
const waysOf = (svg) => {
  if (svg.ways) return svg.ways;
  const flow = [...svg.querySelectorAll(".edgePaths > path")].map((el) => { const c = [...el.classList], id = (p) => (c.find((x) => x.startsWith(p)) || "").slice(3); return { el, from: id("LS-"), to: id("LE-"), back: !el.getAttribute("marker-end") && !!el.getAttribute("marker-start") }; });
  const talk = [...svg.querySelectorAll("[class^=messageLine]")].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map((el, k) => ({ el, k })), state = [...svg.querySelectorAll("path.transition")].map((el) => ({ el }));
  return (svg.ways = flow.length ? flow : talk.length ? talk : state);
};
const pointAt = (el, k) => { if (el.tagName === "line") { const v = (n) => el[n].baseVal.value; return { x: v("x1") + (v("x2") - v("x1")) * k, y: v("y1") + (v("y2") - v("y1")) * k }; } return el.getPointAtLength((el.len = el.len || el.getTotalLength()) * k); };
let runs = [], raf = 0;
const tick = (now) => {
  raf = 0;
  runs = runs.filter((r) => {
    if (!r.el.isConnected) { r.dot.remove(); return false; }
    const t = (now - r.at) / r.ms; if (t < 0) return true; if (t >= 1) { r.dot.remove(); if (r.next) r.next(); return false; }
    const k = t * t * (3 - 2 * t), p = pointAt(r.el, r.back ? 1 - k : k); if (!r.dot.parentNode) r.el.parentNode.append(r.dot);
    r.dot.setAttribute("transform", `translate(${p.x},${p.y})`); r.dot.style.opacity = Math.min(1, t * 8, (1 - t) * 8); return true;
  });
  if (runs.length && !document.hidden) raf = requestAnimationFrame(tick);
};
const dot = () => { const g = document.createElementNS(NS, "g"); g.setAttribute("class", "way-dot"); g.innerHTML = '<circle r="11"/><circle r="5.5"/>'; return g; };
const send = (w, wait) => { const len = w.el.tagName === "line" ? 200 : (w.el.len = w.el.len || w.el.getTotalLength()); runs.push({ el: w.el, back: w.back, dot: dot(), at: performance.now() + wait, ms: Math.min(1700, 650 + len * 2.4) }); return Math.min(1700, 650 + len * 2.4); };
const stop = (svg) => { runs = runs.filter((r) => { if (svg && r.el.ownerSVGElement !== svg) return true; r.dot.remove(); return false; }); };
const go = () => { if (!raf) raf = requestAnimationFrame(tick); };
// Once through the whole drawing: every arrow starts when the light has reached its beginning
const whole = (svg) => {
  const ways = waysOf(svg).slice(0, 40); if (still.matches || !ways.length) return; stop(svg);
  if (ways[0].from == null) { let at = 0; ways.slice(0, 16).forEach((w) => { at += send(w, at) * 0.8; }); return go(); }
  const at = new Map(); ways.filter((w) => !ways.some((x) => x.to === w.from)).concat(ways[0]).forEach((w) => at.has(w.from) || at.set(w.from, 0));
  const left = new Set(ways); for (let r = 0; r < 40 && left.size; r++) { const now = [...left].filter((w) => at.has(w.from)); if (!now.length) { at.set([...left][0].from, 0); continue; } now.forEach((w) => { left.delete(w); const end = at.get(w.from) + send(w, at.get(w.from)); if (!at.has(w.to)) at.set(w.to, end + 60); }); }
  go();
};
const eye = new IntersectionObserver((l) => l.forEach((x) => { if (x.isIntersecting && x.intersectionRatio > 0.55 && !x.target.ran) { const svg = x.target.querySelector(".mermaid svg"); if (svg && !x.target.classList.contains("in3d")) { x.target.ran = true; whole(svg); } } }), { threshold: [0, 0.6] });
export const watchDrawing = (fig) => { const svg = fig.querySelector(".mermaid svg"); if (svg && waysOf(svg).length && !fig.classList.contains("in3d")) eye.observe(fig); };
// The voice names a part: the light runs on the arrows between the named parts, or on those that leave this part
export const movePoint = (fig, els, now) => {
  const svg = fig.querySelector(".mermaid svg"); if (!svg || still.matches) return; const ways = waysOf(svg); if (!ways.length) return;
  const idOf = (e) => { const n = e.closest(".node"); return n && (n.dataset.id || n.id.replace(/^flowchart-|-\d+$/g, "")); }, key = idOf(now); let list = [];
  if (now.matches(".messageText")) { const k = [...svg.querySelectorAll(".messageText")].indexOf(now); list = ways.filter((w) => w.k === k); }
  else if (now.matches(".edgeLabel") || now.closest(".edgeLabels")) { const k = [...svg.querySelectorAll(".edgeLabels > .edgeLabel")].findIndex((x) => x === now || x.contains(now) || now.contains(x)); if (ways[k]) list = [ways[k]]; }
  else if (key) { const said = els.map(idOf).filter((x) => x && x !== key); list = ways.filter((w) => (w.from === key && said.includes(w.to)) || (w.to === key && said.includes(w.from))); if (!list.length) list = ways.filter((w) => w.from === key); if (!list.length) list = ways.filter((w) => w.to === key); }
  if (!list.length) return; stop(svg); list.slice(0, 6).forEach((w) => { send(w, 150); send(w, 1500); }); go();
};
document.addEventListener("visibilitychange", () => { if (!document.hidden && runs.length) go(); });
