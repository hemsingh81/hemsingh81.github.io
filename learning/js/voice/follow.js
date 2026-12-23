/* The sentence being read is highlighted and kept in view */
import { shared } from "lab/voice-state";
import { detail } from "lab/voice-settings";
import { explains, rangeOf } from "lab/page-script";
import { player, pane, movie } from "lab/player";

/* ---------- 3. Highlight and keep it in view ---------- */
let lit = null; shared.hold = 0;                         // hold: you scrolled, so leave the page alone until then
["wheel", "touchmove"].forEach((ev) => detail.addEventListener(ev, () => { shared.hold = Date.now() + 5000; }, { passive: true }));
export const unlight = () => { if (window.CSS && CSS.highlights) CSS.highlights.delete("reading"); if (lit) lit.classList.remove("reading-now", "explaining"); lit = null; detail.querySelectorAll(".pointed").forEach((x) => x.classList.remove("pointed")); };
// Point at the parts of a diagram that the sentence names, like a teacher at the board
const words = (t) => t.toLowerCase().match(/[a-z0-9]{3,}/g) || [];
const point = (el, raw) => {
  const said = words(raw), has = (w) => said.some((x) => x === w || (w.length > 4 && x.slice(0, 5) === w.slice(0, 5)));
  el.querySelectorAll("svg .node, svg text.actor, svg .entityBox, svg .messageText, svg .edgeLabel, svg .mindmap-node, svg .taskText, svg .taskTextOutsideRight, svg .data-point").forEach((n) => {
    const own = n.querySelector(".nodeLabel") || n.querySelector(".label") || n, w = words((own.innerText || own.textContent).split("\n").filter((x) => x.trim())[0] || "").slice(0, 4);
    if (w.length && w.every(has)) n.classList.add("pointed");
  });
  const box = el.querySelector(".mermaid.wide"), first = box && box.querySelector(".pointed");   // a wide drawing: bring that part into view
  if (first) { const r = first.getBoundingClientRect(), b = box.getBoundingClientRect(); if (r.left < b.left || r.right > b.right) box.scrollBy({ left: r.left + r.width / 2 - b.left - b.width / 2, behavior: "smooth" }); }
};
// While something is explained, its whole background has a soft colour: a topic from its heading to the next topic
const tint = document.createElement("div"); tint.className = "why-area"; tint.setAttribute("aria-hidden", "true");
let area = null; shared.moved = null;                    // moved: the explanation that the page has gone to already
const areaRect = (it) => {
  const r = document.createRange(), prose = it.el.closest(".prose"); r.selectNode(it.el);
  if (it.area === "topic" && prose) {
    const why = explains(pane), hs = [...prose.querySelectorAll("h2, h3")], n = +it.el.tagName[1];
    const to = hs.slice(hs.indexOf(it.el) + 1).find((h) => +h.tagName[1] <= n || why.has(h)) || prose.querySelector(":scope > .done-box");
    if (to) r.setEndBefore(to); else r.setEndAfter(prose.lastElementChild);
  }
  return r.getBoundingClientRect();
};
const fit = (it) => {
  const p = tint.parentElement, a = areaRect(it), b = p.getBoundingClientRect(), w = it.el.closest(".prose").getBoundingClientRect();
  tint.style.cssText = `top:${a.top - b.top - 12}px;height:${a.height + 24}px;left:${w.left - b.left - 14}px;width:${w.width + 28}px`;
};
const sizes = window.ResizeObserver && new ResizeObserver(() => { if (area && area.el.isConnected) fit(area); });       // a picture has arrived, or something was opened
export const shade = (it) => {
  const same = it && area && it.el === area.el && it.area === area.area;
  area = it; tint.classList.toggle("on", !!it);
  if (!it || same) return;
  const p = it.el.closest(".pane"); if (tint.parentElement !== p) p.append(tint);
  fit(it);
  if (sizes) { sizes.disconnect(); sizes.observe(it.el.closest(".prose")); }
};
const calm = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
export const light = (it) => {
  unlight();
  if (it.step != null) return movie.show(it.step);
  if (it.demo) return shade(null);
  for (let d = it.el.closest("details"); d; d = d.parentElement.closest("details")) if (it.el.tagName !== "SUMMARY" || d !== it.el.parentElement) d.open = true;
  const r = rangeOf(it);
  if (!it.ex && (it.s != null || it.el.tagName === "TR") && window.CSS && CSS.highlights) CSS.highlights.set("reading", new Highlight(r));
  else { lit = it.el; if (!it.area) lit.classList.add("reading-now"); }
  if (it.ex) lit.classList.add("explaining");
  if (it.fig) point(it.el, it.raw || "");
  shade(it.area ? it : null);
  if (!it.move) shared.moved = null;
  if ((it.ex && !it.see && !it.move) || Date.now() < shared.hold) return;
  const b = r.getBoundingClientRect(), box = detail.getBoundingClientRect();
  if (it.move) {
    // The explanation of a whole topic, table or list: show it from its start, once. After that you can look around in it
    if (shared.moved === it.el) return;
    const a = areaRect(it), top = box.top + (pane.classList.contains("has-sbar") ? 104 : 34); shared.moved = it.el;
    if (a.top < top - 20 || a.bottom > box.bottom - 10) {
      detail.scrollBy({ top: a.top - top, behavior: calm() });
      // Pictures that are drawn on the way push the page down: look once more
      setTimeout(() => { if (area && shared.moved === it.el && Date.now() >= shared.hold) { const y = areaRect(it).top - top; if (Math.abs(y) > 30) detail.scrollBy({ top: y, behavior: calm() }); } }, 1100);
    }
    return;
  }
  // The lowest line that is comfortable to read, and not hidden behind the player
  const pl = player.getBoundingClientRect(), mid = box.top + box.height * 0.45;
  const low = Math.min(box.top + box.height * 0.68, pl.top > mid && pl.left < b.right ? pl.top - 12 : Infinity);
  if (b.top < box.top + 90 || b.bottom > low)
    detail.scrollBy({ top: b.top - box.top - box.height * 0.28, behavior: calm() });
};
