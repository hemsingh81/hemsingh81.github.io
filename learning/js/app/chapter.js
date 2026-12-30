/* Opens one chapter */
import { placeFigures } from "lab/wide";
import { codeTalksOf, placeCode } from "lab/code-walk";
import { placePython } from "lab/py-run";
import { stagesOf, placeStages, autoStage } from "lab/stage";
import { app } from "lab/state";
import { esc, icon, script, kebab, bySlug, detail, status, isCv } from "lab/core";
import { isRead, setRead } from "lab/progress";
import { filmButtons, practice } from "lab/extras";
import { figure, openViewer } from "lab/viewer";
import { shots } from "lab/shots";
import { placeScreens } from "lab/real-screens";
import { scenesOf, placeScenes } from "lab/scenes";
import { withAzureIcons } from "lab/azure-icons";
import { searchBar } from "lab/search-marks";
import { pageNav } from "lab/page-nav";
import { hiddenNow, unfold, storyTools } from "lab/story";
import { lessonsOf } from "lab/lesson-cut";
import { startLessons, LabStudy } from "lab/lesson-page";
import { colourSections, diagramColours, callouts } from "lab/callouts";
import { learnLayer } from "lab/highlights";
import { learnFirst, teachOf } from "lab/learn-first";
import { CHECKED } from "lab/checked";
import { OVERLAPS } from "lab/courses";

app.loadId = 0;
const cvNote = async (x, word) => {
  if (!window.CVLock) await script("../assets/js/lock.js");
  const b = await CVLock.open("notes/cv.lock", word);
  return b && JSON.parse(new TextDecoder().decode(b))[x.md];
};
const askCv = (x, then) => {
  const prose = detail.querySelector(".prose");
  prose.innerHTML = `<form class="cv-lock"><label for="cv-word">🔒 This page is locked. Password:</label><input id="cv-word" type="password" autocomplete="current-password" required><button class="btn-go">Open the CV</button><p role="alert"></p></form>`;
  const f = prose.firstChild, i = f.querySelector("input"), b = f.querySelector("button"), msg = f.querySelector("p"); i.focus({ preventScroll: true });
  f.addEventListener("submit", async (e) => {
    e.preventDefault(); b.disabled = true; msg.textContent = "Opening…";
    let ok = null; try { ok = await cvNote(x, i.value); msg.textContent = "That password isn't right. Please try again."; } catch (err) { msg.textContent = "The CV couldn't be loaded. Check your connection and try again."; }
    if (ok) return then();
    b.disabled = false; i.select();
  });
};
export const showTopic = async (x, section, y, query) => {
  const id = ++app.loadId;
  app.page.abort(); app.page = new AbortController(); const { signal } = app.page;
  const rp = app.resumeP; app.resumeP = null;
  // Deep links (#slug/h-section) scroll to that heading once the note has rendered
  // Back/Forward restore the reading position (y); otherwise deep links scroll to their heading
  const jump = () => {
    if (id !== app.loadId) return;
    if (y != null) { detail.scrollTop = y; return; }
    if (rp != null) { goBack(rp); return; }
    const el = section && document.getElementById(section);
    if (el) { unfold(el); el.scrollIntoView(); }
  };
  const goBack = (p) => { const f = (app.pos[x.slug] || {}).f; detail.scrollTop = (detail.querySelector(".st-on") ? f || 0 : p) * (detail.scrollHeight - detail.clientHeight); };
  app.shown = null;
  document.title = `${x.title} | Learning Lab`;
  const head = `
    <p class="crumb">${icon(x.track.icon)}${esc(x.track.title)}</p>
    <h1>${esc(x.title)}</h1>
    <p class="lead">${esc(x.desc)}</p>
    <p class="note-meta">${x.track.level ? `<span class="lvl">${esc(x.track.level)}</span>` : ""}${x.status !== "done" ? status(x.status) : ""}<span id="meta-extra"></span>${x.md ? `<button type="button" class="listen-btn">🎧 Listen</button><button type="button" class="read-btn${isRead(x.slug) ? " on" : ""}">${isRead(x.slug) ? "✓ Done" : "Mark as done"}</button>` : ""}</p>`;

  // Same topic in other tracks, so you can choose your depth
  const also = [...new Set(OVERLAPS.filter((g) => g.includes(x.slug)).flatMap((g) => g.slice(1)))].filter((sl) => sl !== x.slug && bySlug.has(sl));
  const alsoHtml = also.length ? `<p class="also"><span>Same topic elsewhere</span>${also.map((sl) => {
    const o = bySlug.get(sl);
    return `<a href="#${sl}"${isRead(sl) ? ' class="read"' : ""}>${esc(o.title.replace(/^(Ch \d+|Case \d+) · /, ""))}<em>${esc(o.track.title)}${o.track.level ? " · " + esc(o.track.level) : ""}</em></a>`;
  }).join("")}</p>` : "";

  if (!x.md) {
    detail.innerHTML = `<div class="pane"><header class="note-head">${head}</header>
      <div class="soon">${icon("book")}<p>${x.status === "planned" ? "On the list. Notes will appear here once I start." : "Notes for this topic are being written."}</p></div></div>`;
    return;
  }

  detail.innerHTML = `<div class="pane"><header class="note-head">${head}${alsoHtml}</header><div class="prose"><p class="note-loading">Loading note…</p></div></div>`;
  detail.querySelector(".read-btn").addEventListener("click", () => setRead(x.slug, !isRead(x.slug)));
  let src;
  try {
    if (isCv(x)) { src = await cvNote(x); if (id === app.loadId && src == null) return askCv(x, () => { if (id === app.loadId) showTopic(x, section, y, query); }); }
    else {
      const first = window.firstNote, res = first && first.md === x.md ? await first.res : await fetch(`notes/${x.md}.md`, { cache: "no-cache" }); window.firstNote = null;      // index.html asks for the first one early
      if (!res.ok) throw new Error(res.status);
      src = await res.text();
    }
  } catch (e) {
    if (id === app.loadId) detail.querySelector(".prose").innerHTML = `<p class="note-loading">Couldn't load this note.</p>`;
    return;
  }
  if (id !== app.loadId) return;

  const [plan, stages, codes, teach, scenes] = isCv(x) ? [null] : await Promise.all([lessonsOf(x.slug), stagesOf(x.slug), /^\s*(```|~~~)\w/m.test(src) ? codeTalksOf(x.slug) : null, teachOf(x.slug), scenesOf(x.slug)]);
  if (id !== app.loadId) return;

  // Front matter (title / date / summary override the list entry)
  const meta = {};
  const fm = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (fm) {
    fm[1].split(/\r?\n/).forEach((line) => {
      const m = line.match(/^(\w+):\s*(.*)$/);
      if (m) meta[m[1].toLowerCase()] = m[2].trim();
    });
    src = src.slice(fm[0].length);
  }
  if (isCv(x)) {
    detail.querySelector(".note-meta").insertAdjacentHTML("beforeend", `<button type="button" class="lock-btn" data-lock>🔒 Lock again</button>`);
    detail.querySelector("[data-lock]").addEventListener("click", () => { CVLock.shut(); showTopic(x); });
  }
  if (meta.title) detail.querySelector("h1").textContent = meta.title;
  if (meta.summary) detail.querySelector(".lead").textContent = meta.summary;
  const mins = Math.max(1, Math.round(src.split(/\s+/).filter(Boolean).length / 220));
  const seen = !isCv(x) && meta.date && meta.date <= CHECKED && /https?:\/\/|\bGA\b|\b(?:retires?|retired|preview)\b/.test(src);
  document.getElementById("meta-extra").innerHTML = `${meta.date ? " · " + esc(meta.date) : ""} · ${mins} min to read${seen ? ` · <span class="checked" title="On this day the links of this chapter and its dates, versions and limits were compared with the official pages. Services change, so look at the official page before you decide.">✓ facts checked ${CHECKED}</span>` : ""}`;

  const prose = detail.querySelector(".prose");
  prose.innerHTML = window.marked ? marked.parse(src, { gfm: true }) : `<pre>${esc(src)}</pre>`;
  prose.querySelectorAll("h2, h3").forEach((h) => { h.id = "h-" + (kebab(h.textContent) || "section"); });
  // In a story with a guess, a heading must not say that a clue is false
  if (meta.guess) prose.querySelectorAll("h3").forEach((h) => { if (h.firstChild && h.firstChild.nodeType === 3) h.firstChild.data = h.firstChild.data.replace(/^Red herring:/, "A clue to check:"); });
  app.shown = x.slug;
  jump();
  prose.querySelectorAll("a[href^='http']").forEach((a) => { a.target = "_blank"; a.rel = "noopener"; });
  if (window.hljs) prose.querySelectorAll("pre code:not(.language-mermaid)").forEach((c) => hljs.highlightElement(c));
  prose.querySelectorAll("img").forEach((img) => {
    const fig = figure(img.alt || "Image");
    img.replaceWith(fig);
    fig.appendChild(img);
    img.addEventListener("click", () => openViewer(img, img.alt || "Image"));
  });
  shots(prose);

  // Mermaid diagrams: loaded only when a note uses them, redrawn on theme change
  const blocks = [...prose.querySelectorAll("pre code.language-mermaid")];
  const diagrams = blocks.map((code) => {
    const div = document.createElement("div");
    div.className = "mermaid";
    div.dataset.src = withAzureIcons(code.textContent);
    div.textContent = div.dataset.src;
    // Name the diagram after the heading above it, for the full-screen view
    let h = code.parentElement.previousElementSibling;
    while (h && !/^H[23]$/.test(h.tagName)) h = h.previousElementSibling;
    const fig = figure(h ? h.textContent : "Diagram", () => openViewer(div.querySelector("svg"), h ? h.textContent : "Diagram"));
    code.parentElement.replaceWith(fig);
    fig.appendChild(div); fig.dataset.name = h ? h.textContent : "";
    return div;
  });
  const pane = detail.querySelector(".pane");
  pageNav(x, pane, prose);
  // Opened from the menu and left half way last time: offer to jump back
  const was = app.pos[x.slug];
  if (was && was.p > 0.05 && was.p < 0.97 && !isRead(x.slug) && y == null && rp == null && !section && !query) {
    pane.querySelector(".note-head").insertAdjacentHTML("afterend", `<button type="button" class="resume-here">↓ Continue where you stopped${was.h ? `: <b>${esc(was.h)}</b>` : ""} <em>${Math.round(was.p * 100)}%</em></button>`);
    pane.querySelector(".resume-here").addEventListener("click", (e) => { e.currentTarget.remove(); goBack(was.p); });
  }
  searchBar(pane, prose, query, section);
  colourSections(prose);
  placeCode(prose, codes); if (/^py-/.test(x.slug)) placePython(prose, signal); placeScreens(prose, x.slug);
  placeStages(prose, stages);                          // moving 3D pictures written by hand
  callouts(prose);
  learnLayer(x, pane, prose);
  learnFirst(teach, pane, prose);                     // before the lessons are cut: a link belongs to the lesson of its question
  placeScenes(prose, scenes);
  storyTools(x, pane, prose, meta, mins, section || query);
  jump();
  filmButtons(x, pane, prose);
  // One lesson at a time, with a question at the end (lesson-page.js). Search results show the whole chapter
  if (startLessons(x, pane, prose, plan, { whole: !!query, section, resume: rp, mins })) {
    if (pane.classList.contains("st-on")) { const r = pane.querySelector(".resume-here"); if (r) r.remove(); 
      // The same lesson is open again: go down to the line where you stopped
      if (section || y != null || rp != null) jump(); else if (was && !isRead(x.slug) && !query && was.f > 0.02 && Math.floor(was.p * LabStudy.now().n + 0.001) === LabStudy.partNow()) goBack(was.p); }
  }
  practice().then((p) => p.forChapter(x.slug)).then((h) => { if (h && id === app.loadId) pane.querySelector(".done-box").insertAdjacentHTML("beforebegin", h); }).catch(() => {});
  if (!blocks.length) return;
  try {
    const { default: mermaid } = await import("https://cdn.jsdelivr.net/npm/mermaid@10.9.1/dist/mermaid.esm.min.mjs");
    let line = Promise.resolve();                // one drawing at a time
    const spoilt = (d) => { const g = d.querySelector("svg"); return !g || g.viewBox.baseVal.width < 40 || !!g.querySelector(".error-icon, g[transform*=NaN]"); };
    const draw = (again) => (line = line.then(async () => {
      if (!diagrams[0].isConnected) return;
      // A diagram folded away by story mode has no width: it's drawn when it comes into view
      if (again) diagrams.forEach((d) => { d.removeAttribute("data-processed"); d.textContent = d.dataset.src; });
      const nodes = diagrams.filter((d) => !d.hasAttribute("data-processed") && !hiddenNow(d));
      if (!nodes.length) return;
      const light = document.documentElement.dataset.theme === "light";
      mermaid.initialize({ startOnLoad: false, theme: "base", securityLevel: "strict", themeVariables: diagramColours(light), flowchart: { useMaxWidth: true, padding: 12 } });
      await mermaid.run({ nodes }).catch(() => {});
      // Left the lesson while it was drawn: nothing could be measured, so the drawing is empty or broken. Draw it again
      const bad = nodes.filter((d) => hiddenNow(d) || (spoilt(d) && (d.tries = (d.tries || 0) + 1) < 3));
      bad.forEach((d) => { d.removeAttribute("data-processed"); d.textContent = d.dataset.src; });
      if (bad.some((d) => !hiddenNow(d))) setTimeout(draw, 60);
      // Never smaller than about 11 px text: a wide drawing scrolls sideways inside its box
      nodes.forEach((d) => {
        const svg = d.querySelector("svg"); if (!svg) return;
        svg.style.minWidth = Math.round(svg.viewBox.baseVal.width * .7) + "px";
      });
      for (const d of nodes) await autoStage(d.parentElement, d);            // a drawing of a system moves in 3D
      placeFigures(prose);
    }).catch(() => {}));
    await draw();
    if (id !== app.loadId) return;               // another page was opened while the drawings were made
    jump();
    let wide = prose.clientWidth;
    const size = new ResizeObserver(() => { if (prose.clientWidth && Math.abs(prose.clientWidth - wide) > 8) { wide = prose.clientWidth; placeFigures(prose); } }); size.observe(prose);
    const theme = new MutationObserver(() => draw(true)); theme.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    signal.addEventListener("abort", () => { size.disconnect(); theme.disconnect(); });
    document.addEventListener("lab-figs", () => { if (pane.isConnected) placeFigures(prose); }, { signal });
    const onMode = async () => {
      if (!pane.isConnected) return;
      await new Promise((ok) => { requestAnimationFrame(ok); setTimeout(ok, 150); });  // after the page has scrolled to its new place
      const top = detail.getBoundingClientRect().top, at = [...prose.children].find((e) => e.getBoundingClientRect().bottom > top + 90);
      const was = at && at.getBoundingClientRect().top;
      await draw();
      if (at && at.isConnected) detail.scrollTop += at.getBoundingClientRect().top - was;   // drawings above must not push the text away
    };
    document.addEventListener("lab-mode", onMode, { signal });
  } catch (e) { /* diagram source stays visible as text */ }
};
