/* Start here: which page to show for the address */
import { app } from "lab/state";
import { MOVED } from "lab/courses";
import { bySlug, tree, detail, q, setSide } from "lab/core";
import { pathById, pracBadge } from "lab/progress";
import { practice } from "lab/extras";
import { filter, inTrack } from "lab/sidebar";
import { overview, showPath } from "lab/home";
import { showSearch } from "lab/search";
import { searchBar } from "lab/search-marks";
import { unfold } from "lab/story";
import { showTopic } from "lab/chapter";
import { hideBar } from "lab/highlights";
import { showMe } from "lab/my-learning";
import { showPractise } from "lab/practise-today";
import "lab/tooltip";
import "lab/mic";
import "lab/awake";

/* ---------- Routing: /learning/#<slug> ---------- */
const route = () => {
  const h = location.hash.slice(1), to = MOVED[h] || (MOVED[h.split("/")[0]] && MOVED[h.split("/")[0]] + h.slice(h.split("/")[0].length));      // an old link
  if (to) history.replaceState(history.state, "", "#" + to);
  const raw = location.hash.slice(1);
  const st = history.state || {};
  const page = bySlug.get(raw.split("/")[0]);
  if (!raw.startsWith("h-")) inTrack(page || null);
  if (raw === "search" || raw.startsWith("search/")) {
    let query = "";
    try { query = decodeURIComponent(raw.slice(7).replace(/\+/g, " ")); } catch (e) { /* keep empty */ }
    if (document.activeElement !== q) { q.value = query; filter(); }
    tree.querySelectorAll("a.on").forEach((a) => { a.classList.remove("on"); a.removeAttribute("aria-current"); });
    showSearch(query);
    setSide(false);
    return;
  }
  if (raw === "me") {
    tree.querySelectorAll("a.on").forEach((a) => { a.classList.remove("on"); a.removeAttribute("aria-current"); });
    const me = tree.querySelector(".me-link"); me.classList.add("on"); me.setAttribute("aria-current", "page");
    showMe(); detail.scrollTop = st.y || 0; setSide(false); return;
  }
  if (raw === "practise") {
    tree.querySelectorAll("a.on").forEach((a) => { a.classList.remove("on"); a.removeAttribute("aria-current"); });
    const pr = tree.querySelector(".prac-link"); pr.classList.add("on"); pr.setAttribute("aria-current", "page");
    showPractise(); setSide(false); return;
  }
  if (/^(mock|labs)(\/[\w-]+)?$/.test(raw)) {
    tree.querySelectorAll("a.on").forEach((a) => { a.classList.remove("on"); a.removeAttribute("aria-current"); });
    const a = tree.querySelector(`.px-link[href="#${raw.split("/")[0]}"]`); a.classList.add("on"); a.setAttribute("aria-current", "page");
    app.loadId++; app.shown = null; hideBar(); setSide(false);
    practice().then((p) => { if (location.hash === "#" + raw) return p.show(raw); }).catch(() => { detail.innerHTML = `<div class="pane"><p class="note-loading">This page couldn't be loaded. Check your connection and reload.</p></div>`; });
    return;
  }
  if (raw.startsWith("path/")) {
    const p = pathById.get(raw.slice(5));
    tree.querySelectorAll("a.on").forEach((a) => { a.classList.remove("on"); a.removeAttribute("aria-current"); });
    if (p) { showPath(p); detail.scrollTop = st.y || 0; setSide(false); return; }
  }
  let slug = raw, section;
  try { [slug, section] = decodeURIComponent(raw).split("/"); } catch (e) { /* malformed link */ }
  // In-note heading links (#h-...) just scroll within the open note
  const target = slug.startsWith("h-") && document.getElementById(slug);
  if (target) { unfold(target); target.scrollIntoView(); return; }
  const x = bySlug.get(slug);
  const pane = detail.querySelector(".pane");
  // Words to highlight: from a result just opened, remembered on this history entry,
  // or carried over while moving around the same note
  let query = st.q || null, fromSearch = !!st.fromSearch;
  if (app.pendingQ != null) { query = app.pendingQ; fromSearch = true; }
  else if (!("q" in st) && x && app.shown === slug && pane) query = pane.dataset.q || null;
  app.pendingQ = null;
  if (x && (st.q !== query || !!st.fromSearch !== fromSearch)) history.replaceState({ ...st, q: query, fromSearch }, "");
  tree.querySelectorAll("a").forEach((a) => {
    const on = x ? a.dataset.slug === slug : a.matches('.home-link[href="#"]');
    a.classList.toggle("on", on);
    if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  if (x) {
    const sec = section && section.startsWith("h-") ? section : null;
    if (app.shown === slug && pane) {
      // Same note already open: no reload, just move (and re-highlight if the words changed)
      if ((pane.dataset.q || null) !== query) searchBar(pane, detail.querySelector(".prose"), query, sec);
      const el = sec && document.getElementById(sec);
      if (st.y != null) { if (pane.openPart) pane.openPart(st.pt); detail.scrollTop = st.y; } else if (el) { unfold(el); el.scrollIntoView(); } else if (!sec) detail.scrollTop = 0;
    } else {
      detail.scrollTop = 0;
      showTopic(x, sec, st.y, query);
    }
  } else { app.shown = null; overview(); detail.scrollTop = st.y || 0; }
  setSide(false);
};
window.addEventListener("hashchange", route);
pracBadge();
// After a reload the browser may have forgotten the last scroll position
try { const l = JSON.parse(sessionStorage.getItem("lab-y")); if (l && l.h === location.hash && history.state && history.state.y != null) history.replaceState({ ...history.state, y: l.y, pt: l.pt }, ""); } catch (e) { /* start at the top */ }
route();
