/* The menu on the left, with two views: "this track" (its chapters, and the lessons of the open one, which
   js/lessons/lesson-page.js puts under it) and "all topics" (every track). Also the filter for the search box */
import { app } from "lab/state";
import { label, esc, icon, tree, detail, q, empty, body, sideBtn, setSide, showMenu, menuShown } from "lab/core";
import { isRead, markTree, setRead, chapters, doneIn } from "lab/progress";
import { typing, goSearch } from "lab/search";
import { TRACKS, SHELVES } from "lab/courses";

/* ---------- Left panel: tracks and their topics ---------- */
const item = (t, x) => `<li><a href="#${x.slug}" data-slug="${x.slug}" data-find="${esc((x.title + " " + x.desc + " " + (x.group || "") + " " + t.title).toLowerCase())}">
        <i class="dot-s ${x.status}" title="${label[x.status]}"></i>${esc(x.title)}</a>${x.md ? `<button type="button" class="tick" data-tick="${x.slug}" aria-label="Done: ${esc(x.title)}"></button>` : ""}</li>`;
// Consecutive topics with the same group become one collapsible sub-section
const items = (t) => {
  let html = "";
  for (let i = 0; i < t.topics.length; ) {
    const g = t.topics[i].group;
    if (!g) { html += item(t, t.topics[i++]); continue; }
    const run = [];
    while (i < t.topics.length && t.topics[i].group === g) run.push(t.topics[i++]);
    html += `<li class="sub"><details class="sub-grp">
      <summary><span>${esc(g)}</span><em>${run.length}</em></summary>
      <ul>${run.map((x) => item(t, x)).join("")}</ul></details></li>`;
  }
  return html;
};
const grp = (t) => `
  <details class="grp ${t.tone}" data-track="${t.id}">
    <summary>${icon(t.icon)}<span>${esc(t.title)}</span><em>${t.topics.length}</em></summary>
    <ul>${items(t)}</ul>
  </details>`;
tree.innerHTML = `<a class="home-link" href="#">${icon("layers")}Home · reading paths</a><a class="home-link me-link" href="#me">${icon("cap")}My learning<em id="me-badge"></em></a><a class="home-link prac-link" href="#practise">${icon("cycle")}Practise today<em id="prac-badge"></em></a><a class="home-link px-link" href="#mock">${icon("users")}Mock interviews</a><a class="home-link px-link" href="#labs">${icon("code")}Hands-on labs</a>` + SHELVES.map((sh) => {
  const ts = TRACKS.filter((t) => t.shelf === sh.id);
  return ts.length ? `<div class="shelf" data-shelf="${sh.id}"><p class="shelf-h">${esc(sh.title)}</p>${ts.map(grp).join("")}</div>` : "";
}).join("") + TRACKS.filter((t) => !SHELVES.some((sh) => sh.id === t.shelf)).map(grp).join("");

markTree();
tree.addEventListener("click", (e) => {
  const t = e.target.closest("[data-tick]");
  if (t) setRead(t.dataset.tick, !isRead(t.dataset.tick));
});

/* ---------- Two views ---------- */
const side = document.getElementById("side"), bar = document.createElement("div");
let here = null;                                   // the open chapter
bar.className = "side-top"; bar.hidden = true; side.prepend(bar);
const isOne = () => side.classList.contains("one");
const drawBar = () => {
  bar.hidden = !here; if (!here) return;
  const t = here.track, n = chapters(t).length;
  bar.innerHTML = isOne()
    ? `<button type="button">${icon("arrow-left")}<span>All topics</span></button><h2>${esc(t.title)}</h2><p>${doneIn(t)} of ${n} chapters done</p>`
    : `<button type="button" class="to-page"><span>Back to <b>${esc(here.title)}</b></span></button>`;
};
// Bring the open chapter, and its open lesson, into view
export const toHere = () => {
  const a = here && tree.querySelector(`a[data-slug="${here.slug}"]`); if (!a) return;
  const top = side.getBoundingClientRect().top + bar.offsetHeight, now = a.parentElement.querySelector('[aria-current="step"]');
  side.scrollTop += a.getBoundingClientRect().top - top - 8;
  if (now) { const over = now.getBoundingClientRect().bottom - side.getBoundingClientRect().bottom + 40; if (over > 0) side.scrollTop += over; }
};
const view = (one) => {
  side.classList.toggle("one", one && !!here);
  tree.querySelectorAll(".grp.cur").forEach((g) => g.classList.remove("cur"));
  if (here) {
    const g = tree.querySelector(`[data-track="${here.track.id}"]`), sub = tree.querySelector(`a[data-slug="${here.slug}"]`).closest(".sub-grp");
    g.classList.add("cur"); g.open = true; if (sub) sub.open = true;
    // The filter of an earlier search must not hide chapters here
    if (one) { g.closest(".shelf").hidden = g.hidden = false; g.querySelectorAll("li[hidden]").forEach((li) => { li.hidden = false; }); empty.hidden = true; }
  }
  drawBar();
  if (one) toHere(); else side.scrollTop = 0;
};
// main.js calls this for every page: x is the open chapter, or null
export const inTrack = (x) => { if (x) body.dataset.tone = x.track.tone; else delete body.dataset.tone; if (x && x === here && isOne()) return; here = x; view(!!x); };
bar.addEventListener("click", (e) => { if (e.target.closest("button")) { view(!isOne()); bar.querySelector("button").focus({ preventScroll: true }); } });
document.addEventListener("lab-done", drawBar);
sideBtn.addEventListener("click", () => { const on = !menuShown(); showMenu(on); if (on) toHere(); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && body.classList.contains("side-open")) { setSide(false); sideBtn.focus(); } });
document.querySelector(".scrim").addEventListener("click", () => setSide(false));

/* ---------- Search ---------- */
export const filter = () => {
  const words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  let shown = 0;
  if (words.length && isOne()) view(false);        // the search looks at all topics
  tree.querySelectorAll(".grp").forEach((g) => {
    let n = 0;
    g.querySelectorAll("a[data-find]").forEach((a) => {
      const li = a.parentElement;
      // While search results are showing, the tree also lists every page that has a result
      const hit = words.every((w) => a.dataset.find.includes(w)) || (!!app.hitPages && app.hitPages.q === q.value.trim() && app.hitPages.set.has(a.dataset.slug));
      li.hidden = !hit;
      if (hit) n++;
    });
    // A sub-section shows only while one of its topics is visible
    g.querySelectorAll("li.sub").forEach((s) => {
      const any = [...s.querySelectorAll("a[data-find]")].some((a) => !a.parentElement.hidden);
      s.hidden = !any;
      if (words.length && any) s.firstElementChild.open = true;
    });
    g.hidden = n === 0;
    if (words.length && n) g.open = true;
    // Clearing the search folds everything back, except the open page's own sections
    if (!words.length) {
      const active = g.querySelector("a.on");
      g.open = !!active;
      g.querySelectorAll(".sub-grp").forEach((d) => { d.open = !!(active && d.contains(active)); });
    }
    shown += n;
  });
  tree.querySelectorAll(".shelf").forEach((sh) => { sh.hidden = ![...sh.querySelectorAll(".grp")].some((g) => !g.hidden); });
  empty.hidden = shown > 0;
};
q.addEventListener("input", () => { filter(); if (here && !q.value.trim()) view(true); });
q.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    // Enter opens the top result once results for these words are showing, otherwise searches now
    clearTimeout(typing);
    const top = detail.querySelector(".hit-link");
    const now = decodeURIComponent(location.hash.slice(8).replace(/\+/g, " "));
    if (top && location.hash.startsWith("#search/") && now === q.value.trim()) { app.pendingQ = top.dataset.q; top.click(); setSide(false); }
    else { goSearch(); setSide(false); }
  } else if (e.key === "ArrowDown") {
    const top = detail.querySelector(".hit-link");
    if (top) { e.preventDefault(); top.focus(); }
  } else if (e.key === "Escape") { q.value = ""; filter(); if (here) view(true); q.blur(); }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "/" && document.activeElement !== q && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) {
    e.preventDefault(); q.focus();
  }
});
