/* Your highlights, questions and notes in a page */
import { app } from "lab/state";
import { V, esc, bySlug, store, detail } from "lab/core";
import { logDay } from "lab/progress";
import { LabStudy } from "lab/lesson-page";

/* ---------- What you've learned: highlights, "explain more" asks, notes and ratings ----------
   Everything stays in this browser (localStorage). "Copy for Claude" turns your asks into a
   message you can paste into a chat, so the right passages get a fuller explanation. */
app.marks = store.get("lab-marks", []);     // { id, s: slug, sec, secT, q: quote, k: "hl"|"ask"|"note", n: note, t, done }
export let rates = store.get("lab-rate", {});      // slug -> 1 lost me, 2 mostly, 3 got it
export const saveMarks = () => { store.set("lab-marks", app.marks); meBadge(); };
export const openAsks = () => app.marks.filter((m) => m.k === "ask" && !m.done);
const meBadge = () => { const b = document.getElementById("me-badge"); if (b) b.textContent = openAsks().length ? openAsks().length + " ask" + (openAsks().length > 1 ? "s" : "") : ""; };
meBadge();
const KIND = { hl: "Highlight", ask: "Explain more", note: "Note" };
const norm = (t) => t.replace(/\s+/g, " ").trim();

// Text nodes of the note that readers can select (not diagrams, code blocks stay selectable)
const textNodes = (prose) => {
  const w = document.createTreeWalker(prose, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => n.parentElement.closest(".mermaid, .fig-bar, .learn-box, .sec-ask, script, style") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  const out = []; while (w.nextNode()) out.push(w.currentNode); return out;
};
// Find a saved quote again in the rendered note, preferring the section it came from
const locate = (prose, m) => {
  const nodes = textNodes(prose);
  let flat = "", map = [], prevSpace = true;
  nodes.forEach((n, ni) => {
    for (let i = 0; i < n.data.length; i++) {
      const ch = /\s/.test(n.data[i]) ? " " : n.data[i];
      if (ch === " " && prevSpace) continue;
      flat += ch; map.push([ni, i]); prevSpace = ch === " ";
    }
    if (!prevSpace) { flat += " "; map.push([ni, n.data.length]); prevSpace = true; }
  });
  const q = norm(m.q);
  if (!q) return null;
  const head = m.sec && document.getElementById(m.sec);
  let at = -1, from = 0;
  while ((from = flat.indexOf(q, from)) >= 0) {
    const [ni] = map[from];
    if (at < 0) at = from;
    if (!head || head.compareDocumentPosition(nodes[ni]) & Node.DOCUMENT_POSITION_FOLLOWING) { at = from; break; }
    from++;
  }
  if (at < 0) return null;
  const [sn, so] = map[at], [en, eo] = map[at + q.length - 1];
  return { nodes, sn, so, en, eo: eo + 1 };
};
const paint = (prose, m) => {
  const r = locate(prose, m);
  if (!r) return false;
  for (let i = r.sn; i <= r.en; i++) {
    const n = r.nodes[i];
    const a = i === r.sn ? r.so : 0, b = i === r.en ? Math.min(r.eo, n.data.length) : n.data.length;
    if (b <= a || !n.data.slice(a, b).trim()) continue;
    const rg = document.createRange();
    rg.setStart(n, a); rg.setEnd(n, b);
    const span = document.createElement("span");
    span.className = `u-mark k-${m.k}${m.done ? " done" : ""}`;
    span.dataset.mark = m.id;
    span.title = KIND[m.k] + (m.n ? ": " + m.n : "");
    try { rg.surroundContents(span); } catch (e) { /* crosses an element edge; skip that piece */ }
  }
  return true;
};
const unpaint = (prose, id) => prose.querySelectorAll(`.u-mark[data-mark="${id}"]`).forEach((sp) => sp.replaceWith(...sp.childNodes));
const secOf = (prose, node) => {
  let h = null;
  prose.querySelectorAll("h2, h3").forEach((x) => { if (x.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) h = x; });
  return h;
};
const secTitle = (h) => (h ? h.textContent.trim() : "Introduction");

// One floating toolbar, reused by every note
const tb = document.createElement("div");
tb.className = "sel-bar"; tb.hidden = true;
document.body.append(tb);
let tbState = null;
export const hideBar = () => { tb.hidden = true; tbState = null; };
const placeBar = (rect) => {
  tb.hidden = false;
  const touch = matchMedia("(pointer: coarse)").matches;
  const w = tb.offsetWidth, h = tb.offsetHeight;
  let top = touch || rect.top < 110 ? rect.bottom + 10 : rect.top - h - 10;
  top = Math.min(Math.max(70, top), innerHeight - h - 10);
  const left = Math.min(Math.max(10, rect.left + rect.width / 2 - w / 2), innerWidth - w - 10);
  tb.style.top = top + "px"; tb.style.left = left + "px";
};
const noteForm = (title, value, onSave, extra = "") => {
  tb.innerHTML = `<form class="sb-form"><label>${esc(title)}</label>
    <textarea rows="3" placeholder="Optional: what exactly is unclear, or what you'd like added">${esc(value || "")}</textarea>
    <div class="sb-row">${extra}<button type="button" data-a="cancel">Cancel</button><button type="submit" class="pri">Save</button></div></form>`;
  const f = tb.querySelector("form");
  f.addEventListener("submit", (e) => { e.preventDefault(); onSave(f.querySelector("textarea").value.trim()); hideBar(); });
  f.querySelector('[data-a="cancel"]').addEventListener("click", hideBar);
  f.querySelectorAll("[data-x]").forEach((b) => b.addEventListener("click", () => { onSave(null, b.dataset.x); hideBar(); }));
  setTimeout(() => f.querySelector("textarea").focus({ preventScroll: true }), 0);
};
export const addMark = (x, prose, k, q, h, n) => {
  const m = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), s: x.slug, sec: h ? h.id : "", secT: secTitle(h), q: q.slice(0, 600), k, n: n || "", t: Date.now(), done: false };
  app.marks.push(m); saveMarks();
  if (q) paint(prose, m); else if (h) h.classList.add("has-ask");
  logDay(x.slug);
  flash(k === "ask" ? "Saved. Find it under My learning → Needs more explanation." : k === "note" ? "Note saved." : "Highlighted.");
};
export const flash = (msg) => {
  let t = document.querySelector(".toast");
  if (!t) { t = document.createElement("div"); t.className = "toast"; document.body.append(t); }
  t.textContent = msg; t.classList.add("on");
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("on"), 2600);
};

// A bulb beside each topic that has a hidden, spoken explanation. Hover shows it as a tooltip, a click plays it
const tip = document.createElement("div");
tip.className = "ex-tip"; tip.hidden = true; tip.setAttribute("role", "tooltip"); tip.id = "ex-tip";
document.body.append(tip);
let tipT, castMap = null;                          // castMap: the people in the stories and their voices
const hideTip = (ms = 0) => { clearTimeout(tipT); tipT = setTimeout(() => { tip.hidden = true; }, ms); };
tip.addEventListener("pointerenter", () => clearTimeout(tipT));
tip.addEventListener("pointerleave", () => hideTip(200));
document.addEventListener("keydown", (e) => { if (e.key === "Escape") tip.hidden = true; });
document.addEventListener("pointerdown", (e) => { if (!e.target.closest(".ex-tip, .sec-ex")) tip.hidden = true; });
detail.addEventListener("scroll", () => { tip.hidden = true; }, { passive: true });
const explainLayer = async (x, prose) => {
  tip.hidden = true;
  if (window.LabReader) LabReader.greet();
  if (!window.LabReader || x.slug.startsWith("cv-")) return;
  const get = (f) => fetch(`explain/${f}.json?v=${V}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const hindi = fetch(`explain/hi/pages.json?v=${V}`).then((r) => r.json()).then((l) => (l.includes(x.slug) ? get("hi/" + x.slug) : null)).catch(() => null);
  const [why, talk, who, common, own] = await Promise.all([get(x.slug), get(x.slug + ".blocks"), castMap = castMap || get("cast"), get("keywords/common"), get("keywords/" + x.slug.split("-")[0])]);
  LabReader.setCast(who);
  if (!(why || talk) || !prose.isConnected) return;
  prose.why = why; prose.talk = talk; prose.hi = await hindi; if (!prose.isConnected) return;
  const all_ = { ...common, ...own }; prose.words = Object.keys(all_).length ? all_ : null;
  // The recap of the whole chapter is only spoken: the page shows a button for it, not the text
  const recap = why && why["recap:page"], done = prose.parentElement.querySelector(".done-box");
  if (recap && done) {
    done.insertAdjacentHTML("beforebegin", `<div class="recap-box"><p><b>Quick recap</b> The whole chapter again, in ${Math.max(1, Math.round(recap.split(/\s+/).length / 140))} minutes. Only to listen to.</p><button type="button">🎧 Listen to the recap</button></div>`);
    const box = done.previousElementSibling; box.querySelector("button").addEventListener("click", () => LabReader.explain(box));
  }
  // Diagrams get a bulb too, in the corner of the picture
  const all = [...LabReader.explains(prose.parentElement), ...[...LabReader.talks(prose.parentElement)].filter(([, t]) => t.type === "fig").map(([el, t]) => [el, `${t.b}\n${t.a}`])];
  const hiOf = (h) => { const H = prose.hi, b = H && LabReader.talks(prose.parentElement).get(h), t = H && (b ? H.talk[b.id] : H.why[h.topic]); return b ? t && `${t.b}\n${t.a}` : t; };
  all.forEach(([h, text]) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "sec-ex"; b.setAttribute("aria-label", `Listen to an explanation of this ${h.matches(".figure") ? "diagram" : "topic"}`); b.setAttribute("aria-describedby", "ex-tip");
    const play = () => { tip.hidden = true; LabReader.explain(h); };
    const show = async () => {
      clearTimeout(tipT);
      const texts = await LabReader.inLanguages(prose, text, hiOf(h));       // English, Hinglish in Roman letters, or both
      tip.innerHTML = `<b>💡 Explanation</b><button type="button">🎧 Listen</button>${texts.map((t) => t.split("\n").map((p) => `<p>${esc(p)}</p>`).join("")).join("<hr>")}`;
      tip.querySelector("button").addEventListener("click", play);
      tip.hidden = false;
      const r = b.getBoundingClientRect(), w = tip.offsetWidth, t = tip.offsetHeight;
      tip.style.left = Math.min(Math.max(10, r.left - 20), innerWidth - w - 10) + "px";
      tip.style.top = (r.bottom + 8 + t < innerHeight ? r.bottom + 8 : Math.max(10, r.top - t - 8)) + "px";
    };
    let touch = false;
    b.addEventListener("pointerdown", (e) => { touch = e.pointerType !== "mouse"; });
    b.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") { clearTimeout(tipT); tipT = setTimeout(show, 250); } });
    b.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") hideTip(300); });
    b.addEventListener("focus", () => { if (b.matches(":focus-visible")) show(); });
    b.addEventListener("blur", () => hideTip(200));
    b.addEventListener("click", (e) => { e.preventDefault(); if (touch) show(); else { clearTimeout(tipT); play(); } });
    h.append(b);
  });
  LabReader.sync(); LabStudy.refresh();
};

// Called once a note has rendered: paint saved marks, wire selection, section asks and the rating
export const learnLayer = (x, pane, prose) => {
  hideBar();
  app.marks.filter((m) => m.s === x.slug).forEach((m) => {
    if (m.q) paint(prose, m);
    else if (m.k === "ask" && !m.done) { const h = m.sec && document.getElementById(m.sec); if (h) h.classList.add("has-ask"); }
  });
  // A small "explain more" button on every section heading (handy on phones, where selecting is fiddly)
  prose.querySelectorAll("h2, h3").forEach((h) => {
    if (/^(sources|key takeaways)$/i.test(h.textContent.trim())) return;
    const b = document.createElement("button");
    b.type = "button"; b.className = "sec-ask"; b.setAttribute("aria-label", "Ask for more explanation of this section");
    b.title = "This section needs more explanation";
    b.addEventListener("click", (e) => {
      e.preventDefault();
      tbState = { x, prose };
      noteForm(`Explain more: “${secTitle(h)}”`, "", (n) => { if (n !== null) addMark(x, prose, "ask", "", h, n); });
      placeBar(h.getBoundingClientRect());
    });
    h.append(b);
  });
  explainLayer(x, prose);
  // How well did this page land?
  const rate = document.createElement("div");
  rate.className = "learn-box";
  const drawRate = () => {
    const r = rates[x.slug];
    rate.innerHTML = `<p><b>How well did this page land?</b> Your answer stays in this browser and shows up under <a href="#me">My learning</a>.</p>
      <div class="rate-row">${[[3, "Got it"], [2, "Mostly"], [1, "Lost me"]].map(([v, l]) => `<button type="button" data-v="${v}" class="${r === v ? "on" : ""}">${l}</button>`).join("")}</div>
      ${r === 1 ? `<p class="rate-tip">Tip: press the <span class="sec-ask demo"></span> next to any heading, or select a sentence, and choose <b>Explain more</b>. Then use <b>Copy for Claude</b> on My learning.</p>` : ""}`;
    rate.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => {
      const v = +b.dataset.v;
      if (rates[x.slug] === v) delete rates[x.slug]; else rates[x.slug] = v;
      store.set("lab-rate", rates); logDay(x.slug); drawRate();
    }));
  };
  drawRate();
  const before = pane.querySelector(".path-next, .pager");
  if (before) before.before(rate); else prose.after(rate);
};

// Selecting text in a note shows the toolbar
let selT;
const onSel = () => {
  clearTimeout(selT);
  selT = setTimeout(() => {
    if (tb.contains(document.activeElement) && tb.querySelector("textarea")) return;
    const sel = getSelection();
    const prose = detail.querySelector(".prose");
    if (!app.shown || !prose || !sel.rangeCount || sel.isCollapsed) { if (tbState && tbState.sel) hideBar(); return; }
    const rg = sel.getRangeAt(0);
    if (!prose.contains(rg.commonAncestorContainer) || (rg.commonAncestorContainer.parentElement || rg.commonAncestorContainer).closest?.(".mermaid")) return;
    const q = norm(sel.toString());
    if (q.length < 3) return;
    const x = bySlug.get(app.shown);
    tbState = { sel: true, x, prose, q: q.slice(0, 600), h: secOf(prose, rg.startContainer), r: rg.cloneRange() };
    tb.innerHTML = `${window.LabReader ? `<button type="button" data-k="listen">🎧 Listen from here</button>` : ""}<button type="button" data-k="ask" class="pri">❓ Explain more</button><button type="button" data-k="hl">🖍 Highlight</button><button type="button" data-k="note">✎ Note</button>`;
    tb.querySelectorAll("button").forEach((b) => {
      b.addEventListener("pointerdown", (e) => e.preventDefault());
      b.addEventListener("click", () => {
        const st = tbState; if (!st) return;
        const k = b.dataset.k;
        getSelection().removeAllRanges();
        if (k === "listen") { hideBar(); window.LabReader.from(st.r); return; }
        if (k === "hl") { addMark(st.x, st.prose, "hl", st.q, st.h); hideBar(); return; }
        noteForm(k === "ask" ? "What needs more explanation?" : "Your note", "", (n) => { if (n !== null) addMark(st.x, st.prose, k, st.q, st.h, n); });
      });
    });
    placeBar(rg.getBoundingClientRect());
  }, 220);
};
document.addEventListener("selectionchange", onSel);
document.addEventListener("pointerdown", (e) => { if (!tb.hidden && !tb.contains(e.target) && !e.target.closest(".sec-ask")) { if (!tb.querySelector("textarea") || !tb.querySelector("textarea").value) hideBar(); } });
detail.addEventListener("scroll", () => { if (!tb.hidden && !tb.querySelector("textarea")) hideBar(); }, { passive: true });

// Clicking one of your marks opens it
detail.addEventListener("click", (e) => {
  const sp = e.target.closest(".u-mark");
  if (!sp || !getSelection().isCollapsed) return;
  const m = app.marks.find((z) => z.id === sp.dataset.mark);
  if (!m) return;
  const prose = detail.querySelector(".prose");
  const other = Object.keys(KIND).filter((k) => k !== m.k).map((k) => `<button type="button" data-x="${k}">Make it ${KIND[k].toLowerCase()}</button>`).join("");
  noteForm(`${KIND[m.k]}${m.done ? " (explained)" : ""}`, m.n, (n, to) => {
    if (to === "del") { app.marks = app.marks.filter((z) => z.id !== m.id); saveMarks(); unpaint(prose, m.id); flash("Removed."); return; }
    if (to) { m.k = to; m.done = false; } else m.n = n;
    saveMarks(); unpaint(prose, m.id); paint(prose, m);
  }, `${other}<button type="button" data-x="del" class="danger">Remove</button>`);
  placeBar(sp.getBoundingClientRect());
});
