/* Contents, previous and next, and the small dock */
import { app } from "lab/state";
import { esc, icon, bySlug, store, detail, shortHead } from "lab/core";
import { isRead, pathById, syncDone, setRead } from "lab/progress";
import { viewer } from "lab/viewer";
import { hiddenNow } from "lab/story";
import { sleepy } from "lab/breaks";
import { stopsOf, stopsBox } from "lab/learn-first";

/* ---------- Finding your way around a long note: contents, previous / next, page links ---------- */
export const pageNav = (x, pane, prose) => {
  const heads = [...prose.querySelectorAll("h2, h3")].filter((h) => !/^(sources|how each answer is built)$/i.test(h.textContent.trim()));
  // Previous and next page in the same track (notes only)
  const list = x.track.topics.filter((t) => t.md);
  const i = list.indexOf(x);
  const prev = list[i - 1], next = list[i + 1];
  // Following a reading path: show where you are in it and the next step
  const ap = pathById.get(store.get("lab-path", null));
  const k = ap ? ap.steps.indexOf(x.slug) : -1;
  if (k >= 0) {
    const nx = ap.steps[k + 1] && bySlug.get(ap.steps[k + 1]);
    pane.insertAdjacentHTML("beforeend", `<div class="path-next"><p><a href="#path/${ap.id}">${icon(ap.icon)}${esc(ap.title)}</a><span>Step ${k + 1} of ${ap.steps.length}</span></p>
      ${nx ? `<a class="pn-go" href="#${nx.slug}"><small>Next in your path</small><span>${esc(nx.title)}</span><em>${esc(nx.track.title)}</em></a>` : `<a class="pn-go" href="#path/${ap.id}"><small>Path complete</small><span>Back to the path</span></a>`}</div>`);
    if (nx) stopsOf(ap.id, nx.slug).then((l) => { const go = pane.querySelector(".path-next .pn-go"); if (go) go.insertAdjacentHTML("beforebegin", stopsBox(l)); });
  }
  pane.querySelector(".prose").insertAdjacentHTML("afterend", `<div class="done-box"><p><b>Finished this chapter?</b> Mark it done to track your progress.</p>
    <div><button type="button" class="done-big"></button>${next ? `<a class="done-next" href="#${next.slug}">Done, next chapter ›</a>` : ""}</div></div>`);
  pane.querySelector(".done-big").addEventListener("click", () => setRead(x.slug, !isRead(x.slug)));
  const dn = pane.querySelector(".done-next");
  if (dn) dn.addEventListener("click", () => setRead(x.slug, true));
  syncDone();
  if (prev || next) pane.insertAdjacentHTML("beforeend", `<nav class="pager" aria-label="Previous and next note">
    ${prev ? `<a class="pg-prev" href="#${prev.slug}"><small>Previous</small><span>${esc(prev.title)}</span></a>` : "<span></span>"}
    ${next ? `<a class="pg-next" href="#${next.slug}"><small>Next</small><span>${esc(next.title)}</span></a>` : ""}</nav>`);
  if (heads.length < 5) return;
  const { signal } = app.page;

  // Contents: h2 sections, each opening to its h3 entries
  const link = (h) => `<a href="#${x.slug}/${h.id}" data-id="${h.id}">${esc(h.textContent)}</a>`;
  let html = "", open = false;
  heads.forEach((h) => {
    if (h.tagName === "H2") { if (open) html += "</ul></li>"; html += `<li>${link(h)}<ul>`; open = true; }
    else html += open ? `<li>${link(h)}</li>` : `<li class="solo">${link(h)}</li>`;
  });
  if (open) html += "</ul></li>";
  html = html.replace(/<ul><\/ul>/g, "");
  const tocList = `<ul class="toc-list">${html}</ul>`;
  const toc = document.createElement("details");
  toc.className = "toc";
  toc.innerHTML = `<summary>On this page <em>${heads.length} sections</em></summary>${tocList}`;
  pane.querySelector(".note-head").after(toc);

  // Floating dock: previous / current / next section, and back to top
  const allSteps = heads.filter((h) => h.tagName === "H3").length >= 5 ? heads.filter((h) => h.tagName === "H3") : heads;
  let steps = allSteps;                          // story mode folds some of them away
  const onMode = () => { if (!pane.isConnected) return; steps = pane.matches(".story-mode, .st-on") ? heads.filter((h) => !hiddenNow(h)) : allSteps; onScroll(); };
  document.addEventListener("lab-mode", onMode, { signal });
  const dock = document.createElement("div");
  dock.className = "dock";
  dock.innerHTML = `<button type="button" class="dk-prev" aria-label="Previous section" title="Previous section (k)">‹</button>
    <button type="button" class="dk-cur" aria-haspopup="true" aria-expanded="false" title="Contents (c)">${icon("layers")}<span>Contents</span></button>
    <button type="button" class="dk-next" aria-label="Next section" title="Next section (j)">›</button>
    <button type="button" class="listen-btn dk-listen" aria-label="Listen from here" title="Listen from here">🎧</button>
    <button type="button" class="dk-zz" aria-label="I'm sleepy" title="I'm sleepy">😴</button>
    <button type="button" class="dk-top" aria-label="Back to top" title="Back to top">↑</button>
    <div class="toc-pop" hidden><p>On this page</p>${tocList}</div>`;
  pane.append(dock);
  const pop = dock.querySelector(".toc-pop"), cur = dock.querySelector(".dk-cur");
  const curLabel = cur.querySelector("span");
  const top = () => detail.getBoundingClientRect().top + (pane.classList.contains("has-sbar") ? 90 : 30);
  const at = () => { let k = -1; steps.forEach((h, j) => { if (h.getBoundingClientRect().top <= top() + 4) k = j; }); return k; };
  const setPop = (o) => {
    pop.hidden = !o; cur.setAttribute("aria-expanded", o);
    if (o) {
      const k = at(), id = k >= 0 ? steps[k].id : null;
      pop.querySelectorAll("a").forEach((a) => a.classList.toggle("on", a.dataset.id === id));
      pop.querySelector("a.on")?.scrollIntoView({ block: "center" });
    }
  };
  // Quick repeated clicks step from the last target, not from mid-scroll
  let target = -1, targetAt = 0;
  const step = (d) => {
    const k = Date.now() - targetAt < 800 ? target : at();
    target = Math.min(steps.length - 1, Math.max(0, k < 0 && d > 0 ? 0 : k + d));
    targetAt = Date.now();
    steps[target].scrollIntoView();
  };
  dock.querySelector(".dk-prev").addEventListener("click", () => step(-1));
  dock.querySelector(".dk-next").addEventListener("click", () => step(1));
  dock.querySelector(".dk-zz").addEventListener("click", () => sleepy());
  dock.querySelector(".dk-top").addEventListener("click", () => { detail.scrollTop = 0; });
  cur.addEventListener("click", () => setPop(pop.hidden));
  pop.addEventListener("click", (e) => { if (e.target.closest("a")) setPop(false); });
  document.addEventListener("click", (e) => { if (!pop.hidden && !dock.contains(e.target)) setPop(false); }, { signal });
  let tick;
  const onScroll = () => {
    if (!dock.isConnected) return detail.removeEventListener("scroll", onScroll);
    cancelAnimationFrame(tick);
    tick = requestAnimationFrame(() => {
      const k = at();
      curLabel.textContent = k >= 0 ? shortHead(steps[k].textContent) : "Contents";
      dock.classList.toggle("lifted", detail.scrollTop > 400);
    });
  };
  detail.addEventListener("scroll", onScroll, { passive: true });
  onScroll();
  dockKeys = { step, setPop, pop };
};
let dockKeys = null;
document.addEventListener("keydown", (e) => {
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) || e.metaKey || e.ctrlKey || e.altKey || !viewer.hidden) return;
  if (!dockKeys || !dockKeys.pop.isConnected) return;
  if (e.key === "j") dockKeys.step(1);
  else if (e.key === "k") dockKeys.step(-1);
  else if (e.key === "c") dockKeys.setPop(dockKeys.pop.hidden);
  else if (e.key === "Escape" && !dockKeys.pop.hidden) dockKeys.setPop(false);
});
