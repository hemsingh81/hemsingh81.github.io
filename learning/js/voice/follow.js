/* The sentence being read is highlighted and kept in view */
import { shared } from "lab/voice-state";
import { detail } from "lab/voice-settings";
import { explains, rangeOf, isDrawing } from "lab/page-script";
import { player, pane, movie } from "lab/player";

/* ---------- 3. Highlight and keep it in view ---------- */
let lit = null, gone = 0; shared.hold = 0;                         // hold: you scrolled, so leave the page alone until then
["wheel", "touchmove"].forEach((ev) => detail.addEventListener(ev, () => { shared.hold = Date.now() + 5000; }, { passive: true }));
export const unlight = () => {
  if (shared.unframe) clearTimeout(gone), gone = setTimeout(shared.unframe, 400);               // the next sentence may be about the same picture: no jump back in between
  if (window.CSS && CSS.highlights) ["reading", "part", "part-now"].forEach((n) => CSS.highlights.delete(n));
  if (lit) lit.classList.remove("reading-now", "explaining"); lit = null; clearTimeout(tour); clearTimeout(later); clearTimeout(again);
  detail.querySelectorAll(".pointed").forEach((x) => x.classList.remove("pointed", "now"));
};
/* Point at the parts that the sentence names, like a teacher at the board. A part is a box of a diagram, a label in a
   drawing made of text, or a bold word, a code word or a first cell in the topic that is explained */
let tour = 0, later = 0, again = 0, host = null, opened = null;             // tour: the walk from part to part. host: the block where the last part was
const DULL = /^(yes|no|example|examples|step|own|same|of|to|in|on|at|is|it|by|or|an|as|be|if|no|we|up|do|go|me|my|us|so|a|the|and|for|with|from|one|two|all|any|its|not|are|has|into|each|every|azure|service|services)$/;
const WORD = /[a-z0-9]+(?:-[a-z0-9]+)*/g;               // web-bff is one word
const words = (t) => (t.toLowerCase().match(WORD) || []).filter((x) => x.length > 1);
const stem = (x) => (/-|\d/.test(x) || x.length < 5 ? x : x.replace(/ies$/, "y").replace(/(ing|ed|es|s|e)$/, "")), alike = (x, w) => stem(x) === stem(w);       // message, messages
// Where a name stands as a whole: 99.9 is not in 99.95
const whole = (low, name) => { for (let k = low.indexOf(name); k >= 0; k = low.indexOf(name, k + 1)) if (!/[a-z0-9]$|\d\.$/.test(low.slice(0, k)) && !/^s?[a-z0-9]|^\.\d/.test(low.slice(k + name.length).replace(/^s\b/, ""))) return k; return -1; };
const COUNT = "zero one two three four five six seven eight nine ten eleven twelve".split(" ");
// Where in the sentence is this label said? -1: it is not
const saidAt = (label, raw, said, loose) => {
  const low = raw.toLowerCase(); let best = -1;
  const hit = (k) => { if (k >= 0 && (best < 0 || k < best)) best = k; };
  // Month 9, Week 2, Day 0 to 60: only the number tells it apart, so the number must be said too, as 9 or as nine
  const first = label.split("\n")[0].toLowerCase(), num = first.match(/([a-z]+) (\d+)\b(?!\.\d)/);
  if (num && words(first).filter((x) => !/^\d+$/.test(x) && !DULL.test(x)).length <= 1) { hit(whole(low, num[0])); if (COUNT[num[2]]) hit(whole(low, `${num[1]} ${COUNT[num[2]]}`)); return best; }
  if (loose) {                                           // a whole sentence as a label (pie, timeline, journey): half of its words are enough
    const w = [...new Set(words(label))].filter((x) => x.length > 2 && !DULL.test(x)), at = w.map((x) => said.find((y) => alike(y.w, x))).filter(Boolean);
    if (w.length === 1 && words(label).length > 1) return whole(low, label.replace(/\s+/g, " ").toLowerCase());       // Same week is not the next week
    return w.length && at.length >= Math.max(Math.min(2, w.length), w.length * 0.5) ? Math.min(...at.map((y) => y.at)) : -1;
  }
  label.split("\n").map((l) => l.trim()).filter(Boolean).forEach((line, n) => {
    (line.toLowerCase().match(/[a-z0-9]+(?:[-.][a-z0-9]+)+/g) || []).forEach((id) => hit(whole(low, id)));   // names like web-bff
    if (n > 1) return;
    const w = words(line).filter((x) => !DULL.test(x)).slice(0, 4);
    if (!w.length || (n && w.length < 2)) return;
    // Azure App Service, Payout service, not ok, Instance A, One replica: one word is too little, so its neighbour must be said too, or the name with its capital
    const all = line.toLowerCase().replace(/^\w{1,2} ?[·.:)] /, "").match(WORD) || [], k = w.length === 1 ? all.indexOf(w[0]) : -1, by = [k - 1, k + 1].filter((j) => k >= 0 && /^(azure|services?|not|never|no|one|two|same|own|all|each|every|[a-z]|\d+)$/.test(all[j] || "") && !(j < k && all[j] === "a"));
    if (by.length) {
      by.forEach((j) => [all[j], COUNT[all[j]]].filter(Boolean).forEach((x) => hit(whole(low, j < k ? `${x} ${all[k]}` : `${all[k]} ${x}`))));
      if (by.every((j) => /^(azure|services?)$/.test(all[j]))) said.filter((y) => y.at > 2 && alike(y.w, w[0]) && /[A-Z]/.test(raw[y.at])).slice(0, 1).forEach((y) => hit(y.at));
      return;
    }
    const at = w.map((x) => said.find((y) => alike(y.w, x)));
    if (at.every(Boolean)) hit(Math.min(...at.map((y) => y.at)));
    const parts = /^[A-Z][a-z]+(?:[A-Z][a-z]+)+$/.test(line) ? line.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase() : "";      // StorageClass is said as storage class
    if (parts) hit(whole(low, parts));
  });
  return best;
};
// Which of these labels are said, in the order of the sentence. close: the sentence explains exactly this picture, so when no
// label is said word by word, half of the words is enough, and then one word that only one label of the picture has
const NEAR = /^(first|second|third|other|only|same|this|that|these|then|when|where|which|with|what|more|most|less|than|here|there|their|them|they|your|you|have|will|does|start|starts|left|right|look|watch|find|follow|picture|chart|diagram|about|after|before|again|back|down|over|under|between|both|many|much|some|small|large|big|high|higher|low|lower|good|part|parts|side|line|lines|number|numbers|time|times|new|old|because|next|last|until|still|now|gives|takes|goes|comes|needs|makes|keeps|sends|gets|asks|uses|using|used|work|works|everyone|everybody|people|person|place|places|thing|things|question|questions|answer|answers|support|supports|problem|different|across|share|shares|world|point|points|order|orders|check|checks|real|whole|order|stays|moves|change|changes)$/;
// An everyday example means a box only when it says its name like a name: the Orders service, web-bff. Not: a clean plate
const DAY = /^(mon|tues|wednes|thurs|fri|satur|sun)day|^(january|february|march|april|may|june|july|august|september|october|november|december)\b/i;
const asName = (x, raw) => { const w = raw.slice(x.at).match(/^[\w-]+/); return !!w && x.at > 2 && !/[.!?:"]\s*$/.test(raw.slice(0, x.at)) && !DAY.test(w[0]) && (/[A-Z]/.test(w[0]) || /\w-\w|\d/.test(w[0])) && x.label.includes(w[0]); };
const WHOLE = /^\s*(this|the|here|now|a|these)\b.{0,24}\b(picture|diagram|chart|drawing|timeline|map|graph|sketch)\b/i;        // about the whole picture, not about one part
const named = (list, raw, said, close, eg) => {
  if (eg) return named(list, raw, said, false).filter((x) => asName(x, raw));
  const get = (at) => list.map((x) => ({ ...x, at: at(x) })).filter((x) => x.at >= 0).sort((a, b) => a.at - b.at);
  let hits = get((x) => saidAt(x.label, raw, said, x.loose)); if (hits.length || !close || WHOLE.test(raw)) return hits;
  hits = get((x) => (words(x.label).length > 2 ? saidAt(x.label, raw, said, true) : -1)); if (hits.length) return hits.slice(0, 3);
  const own = (x) => words(x.label).filter((w) => w.length > 4 && !/^\d+$/.test(w) && !DULL.test(w) && !NEAR.test(w)), n = {};
  new Set(list.map((x) => x.label)).forEach((l) => new Set(own({ label: l }).map(stem)).forEach((w) => { n[w] = (n[w] || 0) + 1; }));
  return get((x) => { const y = own(x).filter((w) => n[stem(w)] === 1).map((w) => said.find((s) => alike(s.w, w))).filter(Boolean); return y.length && y.length >= own(x).length / 3 ? Math.min(...y.map((s) => s.at)) : -1; }).slice(0, 3);
};
const LOOSE = "svg .legend, svg .timeline-node, svg switch > foreignObject, svg .noteText, svg .taskTextOutsideLeft";
const NODES = "svg .node, svg text.actor, svg .entityBox, svg .messageText, svg .edgeLabel, svg .mindmap-node, svg .taskText, svg .taskTextOutsideRight, svg .data-point, svg .cluster-label, " + LOOSE;
const plain = (n) => { const t = [...n.querySelectorAll("tspan")].filter((x) => !x.querySelector("tspan")); return (n.innerText || (t.length ? t.map((x) => x.textContent).join(" ") : n.textContent) || "").replace(/[ \t\u00a0]+/g, " ").trim(); };
// The words on a part of a diagram: its own first label that isn't empty. The box of a table has its name beside it
const labelOf = (n) => (n.querySelector(".classTitle") ? plain(n.querySelector(".classTitle")) : n.matches(".entityBox") ? plain(n.parentNode.querySelector(".entityLabel") || n) : [...n.querySelectorAll(".nodeLabel"), ...n.querySelectorAll(".label")].map(plain).find(Boolean) || plain(n));
// The names that explain/<page>.blocks.json gives by hand (key p): ["the words that are said", "the label of the part"].
// A chart has "line 1", "bars 1" or a label of the axis below it, and then the bar over that label is meant
const partsOf = (f, name) => {
  const m = name.match(/^(line|bars) (\d)$/); if (m) return [...f.querySelectorAll(m[1] === "line" ? "[class^=line-plot] path" : "[class^=bar-plot]")].slice(m[2] - 1, +m[2]);
  const k = [...f.querySelectorAll(".bottom-axis .label text")].findIndex((x) => x.textContent.trim() === name), bars = [...f.querySelectorAll("[class^=bar-plot]")].map((g) => g.children[k]).filter(Boolean);
  if (k >= 0) return bars.length ? bars : [f.querySelectorAll(".bottom-axis .label text")[k]];
  return [...f.querySelectorAll(NODES)].filter((n) => labelOf(n).replace(/\s+/g, " ").startsWith(name)).slice(0, 1);
};
const axis = (f) => [...f.querySelectorAll(".bottom-axis .label text")].map((x) => x.textContent.trim()).filter((x) => /[a-z]{3}/i.test(x)).flatMap((label) => partsOf(f, label).map((el) => ({ el, label })));      // the names under the bars of a chart
const given = (f, it, raw) => (it.names || []).flatMap(([said, name]) => { const at = whole(raw.toLowerCase(), said.toLowerCase()); return at < 0 ? [] : partsOf(f, name).map((el) => ({ el, label: name, at })); });
const rangeIn = (nodes, a, b) => {
  const r = document.createRange(); let at = 0, open = false;
  for (const n of nodes) { const len = n.data.length; if (!open && a < at + len) { r.setStart(n, a - at); open = true; } if (open && b <= at + len) { r.setEnd(n, b - at); return r; } at += len; }
  return null;
};
// The labels in a drawing made of text: pieces between lines, arrows and wide gaps
const drawn = (pre) => {
  const w = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT), nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
  const text = nodes.map((n) => n.data).join(""), out = [];
  for (const m of text.matchAll(/[A-Za-z][\w.'&/-]*(?: [\w.'&+/-]*[\w])*/g)) if (m[0].length > 3 || /[A-Z]{2}/.test(m[0])) out.push({ label: m[0], range: rangeIn(nodes, m.index, m.index + m[0].length) });
  return out.filter((x) => x.range);
};
const scope = (it) => {
  if (it.area !== "topic") return [it.el];
  const out = [], to = topicEnd(it.el); for (let e = it.el.nextElementSibling; e && e !== to; e = e.nextElementSibling) if (e.getClientRects().length) out.push(e);
  return out;
};
// Marks that a reader found wrong, key x in explain/<page>.blocks.json: ["start of the sentence", "start of the label"]
const flat = (t) => t.replace(/\s+/g, " ").trim(), off = (it, raw, label) => (it.not || []).some(([s, l]) => flat(raw).startsWith(s) && flat(label).startsWith(l));
const find = (it) => {
  const raw = it.raw || it.say, said = [...raw.toLowerCase().matchAll(WORD)].map((m) => ({ w: m[0], at: m.index })), hosts = [];
  const add = (el, list, more, own = []) => { const hits = [...own, ...named(list, raw, said, more && it.fig && !it.eg && !own.length, it.fig && it.eg).filter((x) => !own.some((y) => y.el === x.el) && !off(it, raw, x.label))].sort((a, b) => a.at - b.at); if (hits.length) hosts.push({ el, hits, w: hits.length + more + (el === host ? 1.5 : 0) }); };
  scope(it).forEach((e) => {
    [...(e.matches(".figure") ? [e] : []), ...e.querySelectorAll(".figure")].forEach((f) => add(f, [...axis(f), ...[...f.querySelectorAll(NODES)].map((n) => ({ el: n, label: labelOf(n), loose: n.matches(LOOSE) }))], 1, it.eg ? [] : given(f, it, raw)));
    [...(e.matches("pre") ? [e] : []), ...e.querySelectorAll("pre")].filter(isDrawing).forEach((p) => add(p, drawn(p), 1));
    [...(e.matches("p") ? [e] : []), ...e.querySelectorAll("p, li, tr")].forEach((p) => {
      if (p.matches("li, tr") && p.querySelector("li, tr")) return;
      add(p, [...p.querySelectorAll("strong, code, td:first-child")].filter((x) => { const s = x.textContent.trim(); return s.length < 60 && !/[:.]$/.test(s) && (/\s|-|[a-z][A-Z]|[A-Z]{2}/.test(s) || s.length > 7); }).map((x) => { const range = document.createRange(); range.selectNodeContents(x); return { range, label: x.textContent.replace(/\n/g, " ") }; }), 0);
    });
  });
  return hosts.sort((a, b) => b.w - a.w)[0] || null;
};
// A moving picture (js/app/stage.js) stays at the top while its part is read
const cover = () => (shared.stageTop ? shared.stageTop() : 0);
// The part of the window where the page can be read: under the bar of the topics, above the player
const zone = () => {
  const box = detail.getBoundingClientRect(), pl = player.getBoundingClientRect(), mid = box.top + box.height * 0.45;
  return { top: box.top + (pane.classList.contains("has-sbar") ? 104 : 34) + cover(), bottom: Math.min(box.bottom, pl.height && pl.top > mid && pl.left < box.right ? pl.top : Infinity) - 14 };
};
// Bring it into view, and only when it's not there already. Something taller than the window: from its top, or stay when it fills the window
// box: tells where it is now. A drawing that appears on the way can stop the scrolling, so look again a second later
const bring = (box, always, tries = 2) => {
  clearTimeout(again); const r = box();
  if (Date.now() < shared.hold || !r.height) return;
  const z = zone(), h = z.bottom - z.top, seen = Math.min(r.bottom, z.bottom) - Math.max(r.top, z.top);
  if (r.top >= z.top && r.bottom <= z.bottom) return;
  if (r.height > h && !always && seen > h * 0.5) return;
  detail.scrollBy({ top: r.height > h ? r.top - z.top : r.top - z.top - (h - r.height) * 0.4, behavior: calm() });
  if (tries) again = setTimeout(() => bring(box, always, tries - 1), 1000);
};
// After a command: what is read now must be on the screen, also when you scrolled just before
export const reveal = (el) => bring(() => el.getBoundingClientRect(), true);
// A line about a setting on a screenshot: the frame goes there. Both stay on the screen when there is room, otherwise the place on the picture
const shotRect = (node) => {
  const f = shared.frame && shared.frame(node); if (!f) return null; clearTimeout(gone);
  const li = (node.nodeType === 1 ? node : node.parentElement).closest("li"), cam = f.closest(".shot-cam");
  return () => {
    const z = zone(), room = z.bottom - z.top, a = cam.getBoundingClientRect(), b = li.getBoundingClientRect(), u = f.offsetParent.getBoundingClientRect(), s = u.height / f.offsetParent.offsetHeight || 1;
    const top = Math.min(a.top, b.top), bottom = Math.max(a.bottom, b.bottom); if (bottom - top <= room) return { top, bottom, height: bottom - top };
    const y = u.top + (f.offsetTop + f.offsetHeight / 2) * s, h = Math.min(room, Math.max(f.offsetHeight * s, room * 0.6)); return { top: y - h / 2, bottom: y + h / 2, height: h };
  };
};
const show = (hit, all) => {
  const r = (hit.el || hit.range).getBoundingClientRect(), wide = hit.el && hit.el.closest(".mermaid.wide");
  detail.querySelectorAll(".pointed.now").forEach((x) => x.classList.remove("now"));
  if (hit.el) hit.el.classList.add("now"); else if (window.CSS && CSS.highlights) CSS.highlights.set("part-now", new Highlight(hit.range));
  if (wide) { const b = wide.getBoundingClientRect(); if (r.left < b.left || r.right > b.right) wide.scrollBy({ left: r.left + r.width / 2 - b.left - b.width / 2, behavior: calm() }); }     // a wide drawing: bring that part into view
  if (hit.el && shared.stagePoint && host.matches(".figure")) shared.stagePoint(host, all, hit.el);
  const z = zone(), h = host, shot = shotRect(hit.el || hit.range.startContainer); if (shot) return bring(shot);
  bring(() => (h.getBoundingClientRect().height <= z.bottom - z.top ? h : hit.el || hit.range).getBoundingClientRect());       // the whole picture when it fits, or else the part
};
// True when something was found to point at. The pointer goes from part to part while the sentence is spoken
const point = (it) => {
  const h = find(it); if (!h) return false;
  host = h.el; const hits = h.hits.some((x) => x.el && x.el.matches(".messageText, .edgeLabel")) ? h.hits.filter((x) => !x.el.matches("text.actor")) : h.hits;
  hits.forEach((x) => x.el && x.el.classList.add("pointed"));
  const ranges = hits.filter((x) => x.range).map((x) => x.range); if (ranges.length && window.CSS && CSS.highlights) CSS.highlights.set("part", new Highlight(...ranges));
  const len = (it.raw || it.say).length, secs = shared.secs ? shared.secs(it) : 0, t0 = performance.now(); let k = 0;
  const step = () => { show(hits[k], hits.map((x) => x.el).filter(Boolean)); if (++k < hits.length) tour = setTimeout(wait, Math.max(350, hits[k].at / len * secs * 1000 - (performance.now() - t0))); };
  const wait = () => { if (shared.playing && !shared.playing()) return; step(); };
  step(); return true;
};
// While something is explained, its whole background has a soft colour: a topic from its heading to the next topic
const tint = document.createElement("div"); tint.className = "why-area"; tint.setAttribute("aria-hidden", "true");
let area = null; shared.moved = null;                    // moved: the explanation that the page has gone to already
const topicEnd = (el) => {
  const prose = el.closest(".prose"), why = explains(pane), hs = [...prose.querySelectorAll("h2, h3")], n = +el.tagName[1];
  return hs.slice(hs.indexOf(el) + 1).find((h) => +h.tagName[1] <= n || why.has(h)) || prose.querySelector(":scope > .done-box");
};
const areaRect = (it) => {
  const r = document.createRange(), prose = it.el.closest(".prose"); r.selectNode(it.el);
  if (it.area === "topic" && prose) {
    const to = topicEnd(it.el);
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
  unlight(); if (shared.stageAt) shared.stageAt(it); const code = shared.codeAt && shared.codeAt(it);
  if (it.step != null) return movie.show(it.step);
  const shot = shared.screenAt && shared.screenAt(it);                      // a real screen: turn to it, and keep the whole picture in view
  const act = shared.actAt && shared.actAt(it); if (act) { shade(null); lit = it.el.closest("p, b"); lit.classList.add("reading-now"); return bring(act, true); }
  if (it.demo) return shade(null);
  for (let d = it.el.closest("details"); d; d = d.parentElement.closest("details")) if (it.el.tagName !== "SUMMARY" || d !== it.el.parentElement) d.open = true;
  const r = rangeOf(it);
  if (!it.ex && (it.s != null || it.el.tagName === "TR") && window.CSS && CSS.highlights) CSS.highlights.set("reading", new Highlight(r));
  else { lit = it.el; if (!it.area) lit.classList.add("reading-now"); }
  if (it.ex) lit.classList.add("explaining");
  shade(it.area ? it : null);
  if (it.kw) { if (it.s != null && window.CSS && CSS.highlights) CSS.highlights.set("part-now", new Highlight(r)); lit.classList.remove("explaining"); return bring(shotRect(r.startContainer) || (() => r.getBoundingClientRect())); }
  if (code) { lit.classList.remove("explaining"); return bring(code, true); }
  if (!it.move) shared.moved = null;
  if (it.ex && it.area && !it.pre) {
    if (point(it)) { shared.moved = it.move ? it.el : null; return; }
    if (it.fig || it.el.matches("pre")) {                 // nothing to point at: the picture stays on the screen
      bring(() => it.el.getBoundingClientRect(), opened !== it.el); opened = it.el;
      later = setTimeout(() => { if (!point(it)) bring(() => it.el.getBoundingClientRect()); }, 1100); return;      // it may have been drawn only now
    }
  }
  const spot = shotRect(it.el); if (spot) return bring(spot, true);
  if (shot) {
    const z = zone(), h = z.bottom - z.top, box = shot.parentElement, b = box.getBoundingClientRect(); if (b.height <= h) return bring(() => box.getBoundingClientRect());
    // A tall screen: from its top to its bottom, one step with each point
    const li = [...shot.querySelectorAll("li")], k = li.indexOf(it.el), y = b.top - z.top + (k > 0 ? (b.height - h) * k / (li.length - 1) : 0);
    if (Date.now() >= shared.hold && Math.abs(y) > 8) detail.scrollBy({ top: y, behavior: calm() }); return;
  }
  if (it.solo && it.el.matches(".figure, pre")) return bring(() => r.getBoundingClientRect());
  if ((it.ex && !it.see && !it.move) || Date.now() < shared.hold) return;
  const b = r.getBoundingClientRect(), box = detail.getBoundingClientRect();
  if (it.move) {
    // The explanation of a whole topic, table or list: show it from its start, once. After that you can look around in it
    if (shared.moved === it.el) return;
    const a = areaRect(it), top = zone().top; shared.moved = it.el;
    if (a.top < top - 20 || a.bottom > box.bottom - 10) {
      detail.scrollBy({ top: a.top - top, behavior: calm() });
      // Pictures that are drawn on the way push the page down: look once more
      setTimeout(() => { if (area && shared.moved === it.el && Date.now() >= shared.hold) { const y = areaRect(it).top - top; if (Math.abs(y) > 30) detail.scrollBy({ top: y, behavior: calm() }); } }, 1100);
    }
    return;
  }
  // The lowest line that is comfortable to read, and not hidden behind the player
  const pl = player.getBoundingClientRect(), mid = box.top + box.height * 0.45;
  const low = Math.min(box.top + box.height * 0.68 + cover() * 0.3, pl.top > mid && pl.left < b.right ? pl.top - 12 : Infinity);
  if (b.top < box.top + Math.max(90, cover() + 16) || b.bottom > low)
    detail.scrollBy({ top: b.top - box.top - Math.max(box.height * 0.28, cover() ? cover() + 34 : 0), behavior: calm() });
};
