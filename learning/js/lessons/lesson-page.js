/* A chapter as a course: one lesson of 10 to 15 minutes at a time, the list of all lessons in the menu under its chapter,
   one question at the end of each. chapter.js calls startLessons() when a chapter is on the page; the player reads only the open lesson */
import { esc, store, detail, tree, setSide, showMenu } from "lab/core";
import { isRead, setRead, logDay, comeBack, lessonLogOf, keepLesson, tickLesson } from "lab/progress";
import { questionsOf } from "lab/practise-today";
import { cut, title, plain } from "lab/lesson-cut";
import { place, askFor } from "lab/lesson-question";
import { rest, restDue, sleepy, speaking } from "lab/breaks";
import { toHere } from "lab/sidebar";

const rail = document.createElement("div"), body = document.body;
rail.className = "rail"; rail.setAttribute("role", "group"); rail.setAttribute("aria-label", "Lessons of this chapter");
const isOn = () => !!store.get("lab-parts", store.get("lab-mode", "full") === "story" ? 0 : 1);
const time = (m) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60 ? (m % 60) + " min" : ""}`.trim());
const TICK = '<svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
let cur = null;                                    // the open chapter: { pane, x, k: open lesson, n, parts, on() }
export const openLesson = () => (cur && cur.pane.isConnected ? cur : null);
const shownPart = (pane) => (cur && cur.pane === pane && cur.on() ? cur : null);

/* ---------- The list of lessons ---------- */
const closeRail = () => { rail.remove(); rail.innerHTML = ""; };
const openMenu = () => { showMenu(true); toHere(); const b = rail.querySelector('[aria-current="step"]'); if (b) b.focus({ preventScroll: true }); };
const setFocus = (on) => { body.classList.toggle("focus", on); setSide(false); store.set("lab-focus", on ? 1 : 0); rail.querySelectorAll('[data-r="focus"]').forEach((b) => b.setAttribute("aria-pressed", on)); document.querySelectorAll(".st-focus").forEach((b) => { b.setAttribute("aria-pressed", on); b.textContent = on ? "Show the menu" : "Focus view"; }); };
const drawRail = () => {
  const m = cur, { x, parts, n } = m, log = lessonLogOf(x.slug), all = isRead(x.slug), done = (p) => all || log.done.includes(p.id);
  const ready = parts.filter(done).length, left = parts.filter((p) => !done(p)).reduce((a, p) => a + p.listen, 0);
  rail.innerHTML = `<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${ready}" aria-label="Lessons finished"><span style="width:${(ready / n) * 100}%"></span></div>
      <p class="rail-sum"><b>${ready} of ${n}</b> lessons finished${left ? ` · ${time(left)} left` : ""}</p>
    <ol>${parts.map((p, j) => {
      const here = j === (m.on() ? m.k : m.at), heads = here ? p.heads.filter((h) => h.tagName !== "H4" && h.id && !(p.heads[0] === h && plain(title(h)) === p.name)) : [];
      return `<li class="${done(p) ? "done" : ""}${here ? " now" : ""}"><button type="button" data-k="${j}"${here ? ' aria-current="step"' : ""}><i>${done(p) ? TICK : j + 1}</i><span>${esc(p.name)}<em>${p.listen} min${done(p) ? " · finished" : ""}</em></span></button>
        ${heads.length > 1 ? `<ul>${heads.map((h) => `<li${h.tagName === "H3" ? ' class="rail-sub"' : ""}><a href="#${x.slug}/${h.id}">${esc(title(h))}</a></li>`).join("")}</ul>` : ""}</li>`;
    }).join("")}</ol>
    <p class="rail-more"><button type="button" data-r="focus" aria-pressed="${body.classList.contains("focus")}">◎ Focus view</button><button type="button" data-r="sleepy">😴 I'm sleepy</button></p>`;
  lamp();
  const fresh = !rail.isConnected;
  if (fresh) tree.querySelector(`a[data-slug="${x.slug}"]`).parentElement.append(rail);
  // Move the menu only when the open lesson isn't on the screen
  const at = rail.querySelector('[aria-current="step"]'), box = tree.parentElement.getBoundingClientRect(), r = at && at.getBoundingClientRect();
  if (fresh || r && (r.top < box.top + 130 || r.bottom > box.bottom)) toHere();
};
/* The section that is read aloud, or that is on the screen, is lit in the menu */
const lamp = () => {
  let on = null;
  rail.querySelectorAll("ol ul a").forEach((a) => { const h = !!cur.sec && a.hash === `#${cur.x.slug}/${cur.sec.id}`; a.classList.toggle("lit", h); if (h) { a.setAttribute("aria-current", "location"); on = a; } else a.removeAttribute("aria-current"); });
  return on;
};
const inMenu = (h) => h.tagName !== "H4" && !!h.id;
const lightMenu = (j, h) => {
  if (j === cur.at && h === cur.sec) return;
  const other = j !== cur.at; cur.at = j; cur.sec = h;
  if (other && !cur.on()) drawRail();
  const a = lamp(), box = tree.parentElement.getBoundingClientRect(), y = a && a.getBoundingClientRect();
  if (y && (y.top < box.top + 130 || y.bottom > box.bottom - 20)) tree.parentElement.scrollTop += y.top - box.top - box.height * .4;
};
const readAt = (el) => {                             // the voice is at this part of the page
  const { parts } = cur, j = cur.on() ? cur.k : parts.findIndex((p) => p.els.some((e) => e.contains(el))); if (j < 0) return;
  lightMenu(j, parts[j].heads.filter((h) => inMenu(h) && (h === el || h.compareDocumentPosition(el) & 4)).pop() || null);
};
let soon = 0;
const seeAt = () => {                                // no voice: the part at the top of the screen
  soon = 0; if (!openLesson() || speaking()) return;
  const y = detail.getBoundingClientRect().top + 160; let j = cur.on() ? cur.k : -1, sec = null;
  cur.parts.forEach((p, n) => { if (cur.on() && n !== cur.k) return; const e = p.els.find((q) => q.offsetParent); if (e && e.getBoundingClientRect().top <= y) { j = n; sec = null; p.heads.forEach((h) => { if (inMenu(h) && h.offsetParent && h.getBoundingClientRect().top <= y) sec = h; }); } });
  lightMenu(j, sec);
};
detail.addEventListener("scroll", () => { if (!soon) soon = requestAnimationFrame(seeAt); }, { passive: true });
rail.addEventListener("click", (e) => {
  const b = e.target.closest("[data-k], [data-r], a"); if (!b || !openLesson()) return;
  if (b.dataset.k) { setSide(false); cur.open(+b.dataset.k); }
  else if (b.dataset.r === "focus") setFocus(!body.classList.contains("focus"));
  else if (b.dataset.r === "sleepy") { setSide(false); sleepy(); }
  else setSide(false);
});
new MutationObserver(() => { if (!openLesson()) { cur = null; closeRail(); } }).observe(detail, { childList: true });
document.addEventListener("lab-done", () => { if (openLesson()) drawRail(); });
if (store.get("lab-focus", 0)) setFocus(true);

/* ---------- The page ---------- */
export const startLessons = (x, pane, prose, plan, { whole = false, section = null, resume = null, mins: full = 1 } = {}) => {
  cur = null; closeRail();
  if (!plan || !prose.children.length) return null;
  const parts = cut(prose, plan), n = parts.length; if (n < 2) return null;
  const me = { pane, x, parts, n, k: 0, at: -1, sec: null, asks: [], own: null, heard: false };
  const head = document.createElement("div"); head.className = "st-head"; prose.before(head);
  const card = document.createElement("section"); card.className = "st-card"; card.setAttribute("aria-label", "A question to remember it better"); prose.after(card);
  const foot = document.createElement("nav"); foot.className = "st-foot"; foot.setAttribute("aria-label", "Previous and next lesson"); card.after(foot);
  let modes = pane.querySelector(".mode-bar");
  if (!modes) {
    modes = document.createElement("div"); modes.className = "mode-bar"; modes.setAttribute("role", "group"); modes.setAttribute("aria-label", "How much to read");
    modes.innerHTML = `<button type="button" data-m="full">Whole chapter <em>${full} min to read</em></button>`;
    pane.querySelector(".note-head").after(modes);
  }
  modes.insertAdjacentHTML("afterbegin", `<button type="button" data-m="parts">${n} short lessons <em>about ${Math.round(parts.reduce((a, p) => a + p.listen, 0) / n)} min each</em></button>`);
  const press = () => { const on = me.on(); modes.querySelectorAll("button").forEach((b) => { if (on) b.setAttribute("aria-pressed", b.dataset.m === "parts"); else if (b.dataset.m === "parts" || !pane.setStory) b.setAttribute("aria-pressed", b.dataset.m !== "parts"); }); };

  // One question for each lesson
  const name = x.title.replace(/^(Ch(apter)?|Case( study)?|Module) \d+ · /, "");
  const ask = (j) => me.asks[j] || (me.asks[j] = askFor(parts[j], j, me.own ? me.own[j] : [], window.LabReader ? LabReader.explains(pane) : null, window.LabReader ? LabReader.talks(pane) : null, name, j === n - 1));
  const drawCard = () => {
    const q = ask(me.k);
    card.innerHTML = `<p class="st-kick">${q.kind === "say" ? "Say it in your own words" : "Stop and answer"}</p>
      <div class="st-q">${q.q}</div>
      <p class="st-how">${q.how || (q.kind === "say" ? "Say the main idea aloud, in one or two sentences, as if you tell it to a new colleague." : "Say your answer aloud first. Then look.")}</p>
      <div class="st-act"><button type="button" class="btn-soft" data-st="show">${q.a ? (q.kind === "say" ? "I said it, compare" : "Show the answer") : "I said it"}</button></div>`;
  };
  const drawFoot = () => {
    const next = parts[me.k + 1], prev = parts[me.k - 1], nx = x.track.topics.filter((t) => t.md), after = nx[nx.indexOf(x) + 1];
    foot.innerHTML = `${prev ? `<button type="button" class="st-prev" data-st="prev">‹ Lesson ${me.k}</button>` : "<span></span>"}
      <button type="button" class="st-next" data-st="${next ? "next" : "end"}"><i>${TICK}</i><span><b>Finish lesson ${me.k + 1}</b>${next ? `Next: ${esc(next.name)} · ${next.listen} min` : isRead(x.slug) ? "This chapter is done" : after ? "and the whole chapter" : "and the whole track"}</span></button>`;
  };
  const answered = (msg) => { const act = card.querySelector(".st-act"); act.innerHTML = `<p>${msg}</p>`; foot.querySelector(".st-next").focus({ preventScroll: true }); };
  const drawHead = () => {
    const p = parts[me.k], first = me.k === 0;
    head.innerHTML = `<p class="st-crumb"><span>Lesson ${me.k + 1} of ${n}</span><span>🎧 ${p.listen} min</span><span>📖 ${p.read} min</span></p>
      <h2 class="st-title">${esc(p.name)}</h2>
      <div class="st-tools"><button type="button" class="listen-btn st-play">▶ Listen to this lesson</button><button type="button" class="st-list">☰ All lessons</button><button type="button" class="st-focus" aria-pressed="${body.classList.contains("focus")}">${body.classList.contains("focus") ? "Show the menu" : "Focus view"}</button></div>`;
    pane.classList.toggle("st-later", !first);
  };
  head.addEventListener("click", (e) => { if (e.target.closest(".st-list")) openMenu(); else if (e.target.closest(".st-focus")) setFocus(!body.classList.contains("focus")); });
  const press1 = (e) => {
    const b = e.target.closest("[data-st]"); if (!b) return;
    const q = ask(me.k), what = b.dataset.st;
    if (what === "show") {
      if (!q.a) return answered("Good. Speaking keeps you awake.");
      card.querySelector(".st-q").insertAdjacentHTML("beforeend", `<div class="st-a" tabindex="-1"><h4>${q.kind === "say" ? "One good way to say it" : "Answer"}</h4>${q.a}</div>`);
      card.querySelector(".st-how").remove();
      card.querySelector(".st-act").innerHTML = `<button type="button" class="btn-soft" data-st="yes">I knew it</button><button type="button" class="btn-soft" data-st="no">Not yet</button>`;
      card.querySelector(".st-a").focus({ preventScroll: true });
    } else if (what === "yes") { logDay(x.slug); answered("Great, that's yours now."); }
    else if (what === "no") {
      logDay(x.slug); if (q.key) comeBack(q.key);
      answered(q.key ? "No problem. It comes back tomorrow in Practise today." : `No problem. <button type="button" class="st-link" data-st="again">Read this topic again</button>`);
    } else if (what === "again") (q.h || parts[me.k].els[0]).scrollIntoView();
    else if (what === "prev") go(me.k - 1);
    else if (what === "next") { tickLesson(x.slug, parts[me.k].id); go(me.k + 1, { play: me.heard }); }
    else if (what === "end") {
      tickLesson(x.slug, parts[me.k].id); if (!isRead(x.slug)) setRead(x.slug, true); drawRail(); drawFoot();
      const d = pane.querySelector(".recap-box") || pane.querySelector(".done-box"); if (d) d.scrollIntoView({ block: "center" });
    }
  };
  card.addEventListener("click", press1); foot.addEventListener("click", press1);

  // Show one lesson. play: the voice was reading, so it goes on with this one
  const show = (k, { scroll = true, play = false } = {}) => {
    me.k = me.at = k = Math.max(0, Math.min(n - 1, k)); me.sec = null; me.heard = false;
    parts.forEach((p, j) => p.els.forEach((e) => e.classList.toggle("st-off", j !== k)));
    pane.classList.add("st-on"); pane.classList.toggle("st-last", k === n - 1);
    keepLesson(x.slug, { n, at: parts[k].id });
    drawHead(); drawCard(); drawFoot(); drawRail(); press();
    if (scroll) { detail.scrollTop = 0; if (!k) head.scrollIntoView(); }
    if (window.LabReader && (play !== null || !speaking())) LabReader.quiet();      // the old lesson is gone, so the voice stops there
    document.dispatchEvent(new Event("lab-mode"));
    if (play && window.LabReader) LabReader.open();
  };
  const go = (k, o) => { show(k, o); if (restDue()) rest(); };
  const off = () => {
    parts.forEach((p) => p.els.forEach((e) => e.classList.remove("st-off")));
    pane.classList.remove("st-on", "st-later", "st-last"); press(); drawRail();
    document.dispatchEvent(new Event("lab-mode"));
  };
  me.open = (k) => { if (pane.showStory && !me.on()) pane.showStory(false); store.set("lab-parts", 1); go(k); };
  modes.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    const on = b.dataset.m === "parts"; store.set("lab-parts", on ? 1 : 0);
    if (on) { if (pane.showStory) pane.showStory(false); show(topPart()); } else { if (me.on()) off(); if (pane.setStory) pane.setStory(b.dataset.m === "story"); press(); }
  });
  // Which lesson is on the screen while the whole chapter is open
  const topPart = () => { const t = detail.getBoundingClientRect().top + 120, j = parts.findIndex((p) => p.els.some((e) => e.getBoundingClientRect().bottom > t)); return Math.max(0, j); };
  me.on = () => pane.classList.contains("st-on");
  pane.toPart = (el) => { if (!me.on()) return; const j = parts.findIndex((p) => p.els.some((e) => e.contains(el))); if (j >= 0 && j !== me.k) show(j, { scroll: false }); };
  pane.openPart = (k) => { if (me.on() && k != null && k !== me.k) show(k, { scroll: false }); };
  pane.through = (p) => (me.on() ? (me.k + Math.min(0.98, p)) / n : p);       // how far you are in the whole chapter
  me.redraw = () => {
    // Not while you answer, and not while the voice reads this lesson: it would ask another question than the card
    const keep = me.on() && (card.querySelector(".st-a, .st-act p") || speaking()) ? me.asks[me.k] : null; me.asks = []; if (keep) return void (me.asks[me.k] = keep);
    if (me.on()) { drawCard(); if (window.LabReader) LabReader.sync(); }
  };
  me.ask = ask; cur = me;
  if (isOn() && !whole) {
    if (pane.showStory) pane.showStory(false);
    const at = history.state && history.state.pt, h = section && document.getElementById(section), was = parts.findIndex((p) => p.id === lessonLogOf(x.slug).at);
    const k = h ? parts.findIndex((p) => p.els.some((e) => e.contains(h))) : at != null ? at : resume != null && was < 0 ? Math.floor(Math.min(0.999, resume) * n) : was >= 0 && !isRead(x.slug) ? was : 0;
    show(k, { scroll: false, play: null });
  } else { press(); drawRail(); }
  // The chapter's own questions arrive a moment later
  questionsOf(x.slug).then((qs) => { if (cur === me) { me.own = place(parts, qs); me.redraw(); } }).catch(() => {});
  return me;
};

/* ---------- For the voice and the reading place ---------- */
export const LabStudy = {
  voice: (pane) => { const m = shownPart(pane); if (!m) return null; const q = m.ask(m.k); return { k: m.k, n: m.n, name: m.parts[m.k].name, before: m.k ? m.parts[m.k - 1].name : "", bar: pane.querySelector(".st-title"), card: pane.querySelector(".st-card"), ask: q.say, kind: q.kind }; },
  // The voice has finished a lesson: go to the question. True when there is a next lesson
  ended: (pane) => { const m = shownPart(pane); if (!m) return false; m.heard = true; pane.querySelector(".st-card").scrollIntoView({ block: "center" }); return m.k < m.n - 1; },
  at: (el, on) => { if (openLesson()) { rail.classList.toggle("voice", on); if (on) readAt(el); } },
  partNow: () => (openLesson() && cur.on() ? cur.k : null),
  now: () => cur, refresh: () => cur && cur.redraw(), sleepy,
};
