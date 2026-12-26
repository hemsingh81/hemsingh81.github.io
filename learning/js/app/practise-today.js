/* Practise today (#practise) */
import { app } from "lab/state";
import { V, esc, icon, kebab, bySlug, store, detail, isCv, plural } from "lab/core";
import { chapters, logDay, cards, dayNo, slugOf, isMock, isWake, wakeKey, hashOf, pool, dueCards, saveCards } from "lab/progress";
import { practice } from "lab/extras";
import { hideBar } from "lab/highlights";
import { TRACKS, SHELVES } from "lab/courses";

/* ---------- Practise today: five questions, and the hard ones come back ----------
   The questions are read straight from the notes: quiz questions, mini-challenges, scenarios and
   interview questions. Only your results are stored: "slug~id" -> { b: step, d: day it comes back, t: time }. */
const BACK = [1, 3, 7, 16, 35, 90];             // days until a question returns, by step
let run = store.get("lab-run", null);           // today's set: { day, src, keys, i, ok: [1 or 0] }
let pracId = 0;
const inDays = (n) => (n === 1 ? "tomorrow" : `in ${n} days`);

const startsQ = (e) => e.tagName === "OL" || (e.tagName === "P" && /^\d+[.)]\s/.test(e.textContent)) || (e.tagName === "BLOCKQUOTE" && /mini-challenge|your turn|try this/i.test(e.textContent.slice(0, 40)));
const questionsIn = (slug, md) => {
  const doc = new DOMParser().parseFromString(marked.parse(md.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, ""), { gfm: true }), "text/html").body;
  const out = [], ids = new Set(); let head = null, inQ = false;
  const add = (q, a, sec, full) => {
    const text = q.map((e) => e.textContent).join(" "), html = (els) => els.map((e) => e.outerHTML).join("");
    if (text.trim().length < 12 || !a.length || !a.map((e) => e.textContent).join("").trim()) return;
    const id = hashOf(text);
    if (ids.has(id)) return;
    ids.add(id); out.push({ key: `${slug}~${id}`, slug, sec, full, q: html(q), a: html(a) });
  };
  const div = (html) => { const d = doc.ownerDocument.createElement("div"); d.innerHTML = html; return d; };
  doc.querySelectorAll("pre code.language-mermaid").forEach((c) => c.parentElement.replaceWith(div("<p><em>There's a diagram here. You'll find it in the chapter.</em></p>")));
  doc.querySelectorAll('a[href^="#h-"]').forEach((a) => a.setAttribute("href", `#${slug}/${a.getAttribute("href").slice(1)}`));
  doc.querySelectorAll("h2, h3, details").forEach((e) => {
    if (e.tagName !== "DETAILS") {
      head = { id: "h-" + (kebab(e.textContent) || "section"), text: e.textContent };
      inQ = e.tagName === "H3" && /^Q\d+\.\s/.test(head.text);
      if (!inQ) return;
      // An interview question: the title and its scenario. The answer is the idea and the short answer
      const q = [div(`<p><strong>${esc(head.text.replace(/^Q\d+\.\s*/, ""))}</strong></p>`)], a = [];
      const rest = []; let short = false;
      for (let n = e.nextElementSibling; n && !/^H[1-4]$/.test(n.tagName); n = n.nextElementSibling) {
        const t = n.textContent.trim();
        if (n.tagName === "BLOCKQUOTE" && /^Scenario\b/.test(t)) q.push(n);
        else if (n.tagName === "BLOCKQUOTE" && /^The idea\b/.test(t)) a.push(n);
        else if (/^(Short answer|In plain English)\b/i.test(t)) { short = true; a.push(n); }
        else if (n.tagName === "P" && /^[A-Z][\w ]{2,30}:/.test(t) && n.firstElementChild && n.firstElementChild.tagName === "STRONG" && t.startsWith(n.firstElementChild.textContent.trim())) short = false;
        else if (short) a.push(n);
        else rest.push(n);
      }
      add(q, a.length ? a : rest, head.id, true);
      return;
    }
    const sum = e.querySelector("summary"), label = sum ? sum.textContent.trim() : "", pick = /^our pick/i.test(label);
    if (inQ || !(pick || /^(show )?answer$/i.test(label)) || e.parentElement.closest("details")) return;
    let q = [];
    if (e.parentElement.tagName === "LI") {
      const d = div(""); for (let n = e.previousSibling; n; n = n.previousSibling) d.prepend(n.cloneNode(true)); q = [d];
    } else {
      for (let n = e.previousElementSibling, k = 0; n && k < 9 && !/^(H[1-6]|DETAILS|HR)$/.test(n.tagName); n = n.previousElementSibling, k++) { q.unshift(n); if (!pick && startsQ(n)) break; }
      if (!pick && q.length && !startsQ(q[0])) q = q.slice(-1);
      q = q.map((n) => (n.tagName === "OL" ? div(n.lastElementChild.innerHTML) : n.cloneNode(true)));
      if (pick && head) q.unshift(div(`<p><strong>${esc(head.text.replace(/^\d+ · /, ""))}</strong></p>`));
      // "3." belongs to the page, not to the question
      const first = q[0] && document.createTreeWalker(q[0], 4).nextNode();
      if (first && !pick) first.data = first.data.replace(/^\s*\d+[.)]\s*/, "");
    }
    const a = e.cloneNode(true); a.querySelector("summary").remove();
    add(q, [div(a.innerHTML)], head && !/^check your/i.test(head.text) ? head.id : "", false);
  });
  return out;
};
const asked = new Map();                        // slug -> its questions, once loaded
export const questionsOf = async (slug) => {
  if (!asked.has(slug) && isMock(slug)) asked.set(slug, await (await practice()).cardsOf(slug).catch((e) => { if (e.message === "404") return []; throw e; }));
  if (!asked.has(slug) && isCv(bySlug.get(slug))) asked.set(slug, []);
  if (!asked.has(slug)) {
    const r = await fetch(`notes/${bySlug.get(slug).md}.md`, { cache: "no-cache" });
    if (!r.ok) throw new Error(r.status);
    asked.set(slug, questionsIn(slug, await r.text()));
  }
  return asked.get(slug);
};
// The "Keep me awake" questions of a chapter. Only the ones you missed come here, never as new questions
const wakes = new Map();
const wakesOf = async (slug) => {
  if (!wakes.has(slug)) {
    const r = await fetch(`explain/awake/${slug}.json?v=${V}`); if (!r.ok && r.status !== 404) throw new Error(r.status);
    wakes.set(slug, r.ok ? Object.values(await r.json()).map(([t, q, a]) => { const key = wakeKey(slug, q); return { key, slug, sec: (cards[key] || {}).sec || "", q: `<p>${esc(q)}</p>`, a: `<p>${t === "w" ? "" : `<strong>${t === "y" ? "Yes" : "No"}.</strong> `}${esc(a)}</p>` }; }) : []);
  }
  return wakes.get(slug);
};
const findCard = async (k) => (await (isWake(k) ? wakesOf : questionsOf)(slugOf(k))).find((c) => c.key === k);
// Old questions first, then new ones from different chapters
const newRun = async (src) => {
  const keys = [];
  for (const k of dueCards(src)) {
    if (keys.length === 5) break;
    if (await findCard(k)) keys.push(k); else { delete cards[k]; saveCards(); }   // the question was changed or removed
  }
  const list = pool(src).map((x) => [Math.random(), x.slug]).sort((a, b) => a[0] - b[0]).map((v) => v[1]);
  for (let round = 0, more = true; keys.length < 5 && more && round < 5; round++) {
    more = false;
    for (const s of list) {
      if (keys.length === 5) break;
      const fresh = (await questionsOf(s)).filter((c) => !cards[c.key] && !keys.includes(c.key));
      if (fresh.length) { keys.push(fresh[Math.floor(Math.random() * fresh.length)].key); more = true; }
    }
  }
  return { day: dayNo(), src, keys, i: 0, ok: [] };
};
export const showPractise = async (src) => {
  const id = ++pracId, live = () => id === pracId && location.hash === "#practise";
  app.shown = null; hideBar();
  document.title = "Practise today | Learning Lab";
  const want = src || store.get("lab-prac-src", "done");
  const opt = (v, l) => { const n = pool(v).length; return `<option value="${v}"${v === want ? " selected" : ""}>${esc(l)} (${n})</option>`; };
  const page = (inner) => {
    detail.innerHTML = `<div class="pane prac-pane">
      <p class="crumb">${icon("cycle")}10 minutes a day</p>
      <h1>Practise today</h1>
      <p class="lead">Five questions. Answer first, aloud if you can. Then open the solution.</p>
      <label class="prac-src">Questions from <select>${opt("done", "Chapters I've done")}${opt("open", "Chapters I've started")}${opt("all", "All chapters")}
        ${SHELVES.map((sh) => `<optgroup label="${esc(sh.title)}">${TRACKS.filter((t) => t.shelf === sh.id && t.id !== "cv" && chapters(t).length).map((t) => opt(t.id, t.title)).join("")}</optgroup>`).join("")}</select></label>
      ${inner}</div>`;
    detail.scrollTop = 0;
    detail.querySelector(".prac-src select").addEventListener("change", (e) => { store.set("lab-prac-src", e.target.value); run = null; showPractise(e.target.value); });
    return detail.querySelector(".pane");
  };
  const again = (pane) => pane.querySelectorAll("[data-more]").forEach((b) => b.addEventListener("click", () => { run = null; showPractise(); }));
  const begun = run && run.day === dayNo() && run.src === want && run.i > 0;      // then the result is shown at the end
  if (!begun && !pool(want).length && !dueCards(want).length) {
    page(`<div class="prac-card"><p>${want === "open" ? "You have no half-read chapters." : "You haven't marked a chapter as done yet."} Choose a module in the list above, or take questions from everywhere.</p>
      <div class="prac-act"><button type="button" class="btn-go">Use all chapters</button></div></div>`)
      .querySelector(".prac-act button").addEventListener("click", () => { store.set("lab-prac-src", "all"); run = null; showPractise("all"); });
    return;
  }
  let card;
  try {
    if (!run || run.day !== dayNo() || run.src !== want || !run.keys.length) {
      page(`<p class="note-loading">Choosing your questions…</p>`);
      const r = await newRun(want);
      if (!live()) return;
      run = r; store.set("lab-run", run);
    }
    while (run.i < run.keys.length && !(card = await findCard(run.keys[run.i]))) run.keys.splice(run.i, 1);
  } catch (e) {
    if (live()) again(page(`<div class="prac-card"><p>The questions couldn't be loaded. Check your connection and try again.</p><div class="prac-act"><button type="button" class="btn-go" data-more>Try again</button></div></div>`));
    return;
  }
  if (!live()) return;
  if (!card) return void pracEnd(page, again);
  const x = bySlug.get(card.slug) || { track: { icon: "users", title: "Mock interview" }, title: await (await practice()).title(card.slug) }, was = cards[card.key], step = was ? Math.min(was.b + 1, BACK.length - 1) : 1;
  const pane = page(`
    <p class="prac-dots" role="img" aria-label="Question ${run.i + 1} of ${run.keys.length}">${run.keys.map((k, n) => `<i class="${n < run.i ? (run.ok[n] ? "yes" : "no") : n === run.i ? "now" : ""}"></i>`).join("")}<span>Question ${run.i + 1} of ${run.keys.length}${!was ? "" : isWake(card.key) && !was.b ? " · you missed this one while listening" : " · you've seen this one before"}</span></p>
    <div class="prac-card">
      <p class="prac-from">${icon(x.track.icon)}<span>${esc(x.track.title)} · ${esc(x.title)}</span></p>
      <div class="prose" tabindex="-1"><div class="prac-q">${card.q}</div></div>
      <div class="prac-act"><button type="button" class="btn-go" data-show>Show the answer</button><button type="button" data-read>🎧 Read it to me</button></div>
    </div>`);
  const prose = pane.querySelector(".prose"), act = pane.querySelector(".prac-act");
  const tidyUp = (el) => {
    if (window.hljs) el.querySelectorAll("pre code").forEach((c) => hljs.highlightElement(c));
    el.querySelectorAll("a[href^='http']").forEach((a) => { a.target = "_blank"; a.rel = "noopener"; });
  };
  const read = (el) => { if (!window.LabReader) return; const r = document.createRange(), t = document.createTreeWalker(el, 4); let n = t.nextNode(); while (n && !n.data.trim()) n = t.nextNode(); if (!n) return; r.selectNodeContents(n); LabReader.sync(); LabReader.from(r); };
  tidyUp(prose);
  if (run.i) prose.focus({ preventScroll: true });
  act.querySelector("[data-read]").addEventListener("click", () => read(prose));
  act.querySelector("[data-show]").addEventListener("click", () => {
    const a = document.createElement("div"); a.className = "prac-a"; a.tabIndex = -1;
    a.innerHTML = `<h4>Answer</h4>${card.a}`;
    prose.append(a); tidyUp(a);
    act.innerHTML = `<p>Did you know it?</p><button type="button" data-ok="1">✓ I knew it <small>back ${inDays(BACK[step])}</small></button><button type="button" data-ok="0">↺ Not yet <small>back tomorrow</small></button>
      <span class="prac-more"><button type="button" data-read>🎧 Read the answer</button><a href="#${isMock(card.slug) ? "mock/" : ""}${card.slug}${card.sec ? "/" + card.sec : ""}">${isMock(card.slug) ? "Open the interview" : card.full ? "Full answer" : "Open the chapter"} ›</a></span>`;
    a.focus({ preventScroll: true });
    act.querySelector("[data-read]").addEventListener("click", () => read(a));
    act.querySelectorAll("[data-ok]").forEach((b) => b.addEventListener("click", () => {
      const ok = +b.dataset.ok, n = ok ? step : 0;
      cards[card.key] = { ...was, b: n, d: dayNo() + BACK[n], t: Date.now() };
      run.ok[run.i++] = ok; store.set("lab-run", run); saveCards(); logDay(card.slug);
      showPractise();
    }));
  });
};
const pracEnd = (page, again) => {
  const n = run.keys.length, ok = run.ok.filter(Boolean).length, no = run.keys.filter((k, i) => !run.ok[i]);
  if (!n) return void again(page(`<div class="prac-card"><p>There are no new questions here. You've seen them all, and none has to be repeated today. Choose another module in the list above.</p></div>`));
  const total = Object.keys(cards).length, due = Object.values(cards).filter((c) => c.d === dayNo() + 1).length;
  const pane = page(`<div class="prac-card prac-end">
      <h2 tabindex="-1">${ok === n ? "All of them. Very good!" : `You knew ${ok} of ${n}.`}</h2>
      <p>${no.length ? `${no.length === 1 ? "One question comes" : `${no.length} questions come`} back tomorrow. Read about ${no.length === 1 ? "it" : "them"} again:` : "They'll come back later, to check that you still know them."}</p>
      ${no.length ? `<ul>${[...new Set(no.map(slugOf))].map((s) => (bySlug.has(s) ? `<li><a href="#${s}">${esc(bySlug.get(s).title)}</a></li>` : `<li><a href="#mock/${s}">The mock interview</a></li>`)).join("")}</ul>` : ""}
      <div class="prac-act"><button type="button" class="btn-go" data-more>Five more</button><a href="#me">My learning ›</a></div>
      <p class="prac-sum">You've practised ${plural(total, "question")} so far. Tomorrow: ${due} to repeat.</p>
    </div>`);
  again(pane);
  pane.querySelector("h2").focus({ preventScroll: true });
};
