/* Left panel: the tracks, their pages, and the filter */
import { app } from "lab/state";
import { label, esc, icon, tree, detail, q, empty, body, sideBtn } from "lab/core";
import { isRead, markTree, setRead } from "lab/progress";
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
  <details class="grp" data-track="${t.id}">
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
export const setSide = (open) => {
  body.classList.toggle("side-open", open);
  sideBtn.setAttribute("aria-expanded", open);
};
sideBtn.addEventListener("click", () => setSide(!body.classList.contains("side-open")));
document.querySelector(".scrim").addEventListener("click", () => setSide(false));

/* ---------- Search ---------- */
export const filter = () => {
  const words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
  let shown = 0;
  tree.querySelectorAll(".grp").forEach((g) => {
    let n = 0;
    g.querySelectorAll("li:not(.sub)").forEach((li) => {
      const a = li.firstElementChild;
      // While search results are showing, the tree also lists every page that has a result
      const hit = words.every((w) => a.dataset.find.includes(w)) || (!!app.hitPages && app.hitPages.q === q.value.trim() && app.hitPages.set.has(a.dataset.slug));
      li.hidden = !hit;
      if (hit) n++;
    });
    // A sub-section shows only while one of its topics is visible
    g.querySelectorAll("li.sub").forEach((s) => {
      const any = [...s.querySelectorAll("li")].some((li) => !li.hidden);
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
q.addEventListener("input", filter);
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
  } else if (e.key === "Escape") { q.value = ""; filter(); q.blur(); }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "/" && document.activeElement !== q && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) {
    e.preventDefault(); q.focus();
  }
});
