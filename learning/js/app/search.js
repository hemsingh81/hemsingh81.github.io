/* Search in all pages (#search/<words>) */
import { app } from "lab/state";
import { V, esc, icon, kebab, bySlug, all, detail, q, reEsc, isCv, store } from "lab/core";
import { filter } from "lab/sidebar";
import { TRACKS } from "lab/courses";

/* ---------- Keyword search across every note ----------
   search-index.json (built by tools/build-search-index.py) holds every h2/h3 section of every
   note: its heading, a short summary and the technical terms it uses. It loads the first
   time someone searches. Results live at #search/<words>, so Back returns to them. */
export const enc = (s) => encodeURIComponent(s).replace(/%20/g, "+");
export const words = (s) => s.toLowerCase().replace(/[“”"]/g, " ").split(/\s+/).filter((w) => w.length > 1 || /\d/.test(w));
export const qNum = (s) => { const m = s.trim().match(/^q\s*(\d{1,4})$/i); return m ? +m[1] : null; };
export const markRe = (ws) => ws.length ? new RegExp(`(${ws.map(reEsc).sort((a, b) => b.length - a.length).join("|")})`, "gi") : null;
const marked_ = (text, re) => re ? esc(text).replace(re, "<mark>$1</mark>") : esc(text);

let IDX = null;
const loadIndex = () => IDX || (IDX = fetch(`search-index.json?v=${V}`).then((r) => {
  if (!r.ok) throw new Error(r.status);
  return r.json();
}).then((d) => {
  const rows = [];
  // Each page itself is searchable by its title and description
  all.forEach((x) => rows.push({ x, lvl: 1, h: x.title, sum: x.desc, terms: "", id: null }));
  d.s.forEach(([pi, lvl, h, sum, terms], k) => {
    const x = bySlug.get(d.p[pi]);
    if (x) rows.push({ x, k, lvl, h, sum, terms, id: "h-" + (kebab(h) || "section") });
  });
  rows.forEach((r) => {
    r.lh = r.h.toLowerCase(); r.ls = r.sum.toLowerCase(); r.lt = r.terms.toLowerCase();
    r.lp = (r.x.title + " " + (r.x.group || "") + " " + r.x.track.title).toLowerCase();
  });
  return rows;
}).catch((e) => { IDX = null; throw e; }));

const find = (rows, query) => {
  const n = qNum(query);
  if (n != null) return rows.filter((r) => r.lvl > 1 && r.h.startsWith(`Q${n}.`)).map((r) => ({ r, score: 100 }));
  const ws = words(query);
  if (!ws.length) return [];
  const phrase = ws.length > 1 ? ws.join(" ") : null;
  const out = [];
  for (const r of rows) {
    let score = 0, ok = true;
    for (const w of ws) {
      let s = 0;
      if (r.lh.includes(w)) s += 10 + (new RegExp(`(^|[^a-z0-9])${reEsc(w)}`).test(r.lh) ? 4 : 0);
      if (r.lt.includes(w)) s += 4;
      if (r.ls.includes(w)) s += 3;
      if (!s && r.lp.includes(w)) s = 1;
      if (!s) { ok = false; break; }
      score += s;
    }
    if (!ok) continue;
    if (phrase && r.lh.includes(phrase)) score += 15;
    else if (phrase && r.ls.includes(phrase)) score += 6;
    if (r.lvl === 1) score += 3;
    out.push({ r, score });
  }
  return out.sort((a, b) => b.score - a.score);
};

// Group hits by page, best page first
const groupHits = (hits) => {
  const groups = new Map();
  hits.forEach((h) => {
    const k = h.r.x.slug;
    if (!groups.has(k)) groups.set(k, { x: h.r.x, hits: [] });
    groups.get(k).hits.push(h);
  });
  return [...groups.values()];
};

const hitHtml = (r, re, ws, q) => {
  const href = r.id ? `#${r.x.slug}/${r.id}` : `#${r.x.slug}`;
  const why = r.terms ? r.terms.split(" ").filter((t) => ws.some((w) => t.toLowerCase().includes(w))).slice(0, 5) : [];
  return `<li><a class="hit-link" href="${href}" data-q="${esc(q)}">
    <span class="r-h">${r.lvl === 1 ? icon("book") : ""}${marked_(r.h, re)}</span>
    ${r.sum ? `<span class="r-s">${marked_(r.sum, re)}</span>` : ""}
    ${why.length ? `<span class="r-t">Mentions ${why.map((t) => `<code>${marked_(t, re)}</code>`).join(" ")}</span>` : ""}</a></li>`;
};

const PER = 4, PAGES = 30;
const renderHits = (box, groups, q, limit) => {
  const ws = qNum(q) != null ? [] : words(q);
  const re = markRe(ws);
  box.innerHTML = groups.slice(0, limit).map((g, gi) => `
    <section class="rg">
      <a class="rg-head" href="#${g.x.slug}">${icon(g.x.track.icon)}<span>${esc(g.x.track.title)}</span><b>${esc(g.x.title)}</b><em>${g.hits.length}</em></a>
      <ol>${g.hits.slice(0, PER).map((h) => hitHtml(h.r, re, ws, q)).join("")}</ol>
      ${g.hits.length > PER ? `<button type="button" class="rg-more" data-g="${gi}">Show ${g.hits.length - PER} more on this page</button>` : ""}
    </section>`).join("")
    + (groups.length > limit ? `<button type="button" class="more-pages">Show more pages (${groups.length - limit} left)</button>` : "");
  box.querySelectorAll(".rg-more").forEach((b) => b.addEventListener("click", () => {
    b.previousElementSibling.innerHTML = groups[+b.dataset.g].hits.map((h) => hitHtml(h.r, re, ws, q)).join("");
    b.remove();
  }));
  const more = box.querySelector(".more-pages");
  if (more) more.addEventListener("click", () => renderHits(box, groups, q, limit + PAGES));
};

// Full-text pass: reads every note (or one track's notes) and finds sections the index missed
const texts = new Map();
const sectionsOf = (src) => {
  src = src.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "").replace(/```mermaid[\s\S]*?```/g, "");
  const out = []; let cur = { h: null, lines: [] }, fence = false;
  src.split("\n").forEach((line) => {
    if (line.startsWith("```")) fence = !fence;
    const m = !fence && line.match(/^#{2,3} (.+)$/);
    if (m) { out.push(cur); cur = { h: m[1].replace(/`/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\*\*/g, ""), lines: [] }; }
    else cur.lines.push(line);
  });
  out.push(cur);
  return out.map((s) => ({ h: s.h, text: s.lines.join(" ").replace(/`|\*\*|^>\s?/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\s+/g, " ").trim() }));
};
const deepSearch = async (q, track, seen, box, status) => {
  const ws = words(q);
  if (!ws.length) return;
  const re = markRe(ws);
  const pages = all.filter((x) => x.md && (!track || x.track.id === track));
  let done = 0, found = 0;
  const queue = [...pages];
  const worker = async () => {
    while (queue.length) {
      const x = queue.shift();
      let src = texts.get(x.md);
      if (src == null) {
        if (isCv(x)) src = "";                    // locked: not searched
        else try { const r = await fetch(`notes/${x.md}.md`); src = r.ok ? await r.text() : ""; } catch (e) { src = ""; }
        texts.set(x.md, src);
      }
      const hits = [];
      sectionsOf(src).forEach((s) => {
        const lt = s.text.toLowerCase();
        if (!ws.every((w) => lt.includes(w) || (s.h || "").toLowerCase().includes(w))) return;
        const id = s.h ? "h-" + (kebab(s.h) || "section") : null;
        if (seen.has(`${x.slug}/${id}`) || (s.h && /^(sources|how each answer is built)$/i.test(s.h))) return;
        const at = Math.max(0, lt.indexOf(ws[0]) - 80);
        const snip = (at ? "…" : "") + s.text.slice(at, at + 220) + "…";
        hits.push({ r: { x, lvl: s.h ? 3 : 1, h: s.h || x.title, sum: snip, terms: "", id } });
      });
      if (hits.length) {
        found += hits.length;
        box.insertAdjacentHTML("beforeend", `<section class="rg">
          <a class="rg-head" href="#${x.slug}">${icon(x.track.icon)}<span>${esc(x.track.title)}</span><b>${esc(x.title)}</b><em>${hits.length}</em></a>
          <ol>${hits.map((h) => hitHtml(h.r, re, ws, q)).join("")}</ol></section>`);
      }
      status.textContent = `Read ${++done} of ${pages.length} notes · ${found} more section${found === 1 ? "" : "s"} found`;
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  status.textContent = `Full text searched: ${pages.length} notes, ${found} more section${found === 1 ? "" : "s"} found.`;
};

/* ---------- By meaning ----------
   "stop paying twice" finds idempotency. First any of the words, at once; then small open models in this browser (js/voice/ask-worker.js)
   put the best answers on top. They are loaded once, about 55 MB, so a phone or a saving connection is asked first */
const MANY = 8, FAR = -7; let turn = 0;
const mayLoad = () => { const c = navigator.connection; return !!store.get("lab-mean", 0) || !(c && (c.saveData || c.type === "cellular")) && (!matchMedia("(pointer: coarse)").matches || !!(c && c.type === "wifi")); };
const byMeaning = async (query, rows, none, box) => {
  const me = ++turn, here = () => me === turn && box.isConnected, of = new Map(rows.filter((r) => r.k != null).map((r) => [r.k, r])), big = words(query).filter((w) => w.length > 3 && !/^(?:what|when|where|which|with|that|this|from|have|does|them|they|there|into|only|more|some|your)$/.test(w)), re = markRe(big);
  const show = (l, note, more = "") => {
    box.innerHTML = l.length || more ? `<section class="rg mean"><p class="mean-top">${icon("sparkles")}<b>${note === "same words" ? "Closest answers" : "Best answers by meaning"}</b><em>${note}</em></p>${more}
      <ol>${l.map((r) => hitHtml(r, re, [], query).replace('<span class="r-h">', `<span class="r-p">${esc(r.x.track.title)} · ${esc(r.x.title)}</span><span class="r-h">`)).join("")}</ol></section>` : "";
  };
  let first = [];
  try {
    const { rowsFor, status } = await import("lab/ask");
    first = none ? ((await rowsFor(query, "words")) || []).map((k) => of.get(k)).filter(Boolean).slice(0, MANY) : []; if (!here()) return;
    if (!mayLoad()) {
      show(first, first.length ? "same words" : "", `<button type="button" class="mean-go">Search by meaning <small>loads about 55 MB once</small></button>`);
      box.querySelector(".mean-go").onclick = () => { store.set("lab-mean", 1); byMeaning(query, rows, none, box); }; return;
    }
    show(first, "searching…", first.length ? "" : `<p class="mean-wait">Searching by meaning…</p>`);
    await new Promise((ok) => setTimeout(ok, 350)); if (!here()) return;          // still typing: wait
    const wait = setInterval(() => { const n = here() && box.querySelector(".mean-top em"); if (n) n.textContent = status.ready ? "searching…" : `loading once, ${Math.round(status.p * 100)} %`; }, 500);
    const found = await rowsFor(query, "meaning").finally(() => clearInterval(wait)); if (!here()) return;
    const l = (found || []).filter(([, s], n) => s > FAR && (n < 3 || s > found[0][1] - 7)).map(([k]) => of.get(k)).filter(Boolean).slice(0, MANY);
    show(l.length ? l : first, l.length ? "" : first.length ? "same words" : "");
    if (none && !l.length && !first.length) detail.querySelector("#s-sum").innerHTML = `Nothing here fits <b>${esc(query)}</b>. Try other words.`;
    if (l.length && app.hitPages && app.hitPages.q === query) { l.forEach((r) => app.hitPages.set.add(r.x.slug)); if (q.value.trim() === query) filter(); }          // the menu on the left shows them too
  } catch (e) { if (here()) show(first, first.length ? "same words" : ""); }
};

export const showSearch = async (query) => {
  app.shown = null;
  const st = history.state || {};
  document.title = `${query ? `Search: ${query}` : "Search"} | Learning Lab`;
  detail.innerHTML = `<div class="pane search-pane">
    <p class="kicker">Search</p>
    <h1>${query ? `Results for <span class="grad">${esc(query)}</span>` : "Search the Learning Lab"}</h1>
    <p class="lead" id="s-sum">${query ? "Searching…" : "Type a word, a phrase, a product or a question number (for example <code>HttpClient</code>, <code>split queries</code> or <code>Q457</code>). Every heading, summary and technical term in every note is searched."}</p>
    <div class="results" id="s-mean"></div>
    <div class="chips" id="s-chips"></div>
    <div class="results" id="s-res"></div>
    <div class="deep" id="s-deep" hidden><button type="button" class="deep-btn">Search the full text of every note</button><span class="deep-st"></span>
      <p class="deep-hint">Slower: it reads each note, so use it when the quick results above don't have what you need.</p></div>
    <div class="results" id="s-deep-res"></div>
  </div>`;
  if (!query) return;
  let rows;
  try { rows = await loadIndex(); } catch (e) {
    detail.querySelector("#s-sum").textContent = "The search index couldn't load. Check your connection and try again.";
    return;
  }
  if (location.hash.slice(1).split("/")[0] !== "search") return;
  const hits = find(rows, query);
  app.hitPages = { q: query, set: new Set(hits.map((h) => h.r.x.slug)) };
  if (q.value.trim() === query) filter();
  const sum = detail.querySelector("#s-sum"), chipsBox = detail.querySelector("#s-chips"), res = detail.querySelector("#s-res");
  const byTrack = new Map();
  hits.forEach((h) => byTrack.set(h.r.x.track.id, (byTrack.get(h.r.x.track.id) || 0) + 1));
  let track = st.t && byTrack.has(st.t) ? st.t : null;
  const draw = () => {
    const shownHits = track ? hits.filter((h) => h.r.x.track.id === track) : hits;
    const groups = groupHits(shownHits);
    sum.innerHTML = hits.length
      ? `${shownHits.length} section${shownHits.length === 1 ? "" : "s"} on ${groups.length} page${groups.length === 1 ? "" : "s"}. Open one, then use <b>Back to results</b> (or your browser's Back) to return here.`
      : `No section has all the words of <b>${esc(query)}</b>. These are the closest ones.`;
    chipsBox.innerHTML = byTrack.size > 1 ? [`<button type="button" data-t="" class="${track ? "" : "on"}">All <em>${hits.length}</em></button>`]
      .concat(TRACKS.filter((t) => byTrack.has(t.id)).map((t) => `<button type="button" data-t="${t.id}" class="${track === t.id ? "on" : ""}">${esc(t.title)} <em>${byTrack.get(t.id)}</em></button>`)).join("") : "";
    renderHits(res, groups, query, PAGES);
    const deep = detail.querySelector("#s-deep");
    deep.hidden = qNum(query) != null;
    detail.querySelector("#s-deep-res").innerHTML = "";
    deep.querySelector(".deep-st").textContent = "";
    const btn = deep.querySelector(".deep-btn");
    btn.disabled = false;
    btn.onclick = () => {
      btn.disabled = true;
      const seen = new Set(shownHits.map((h) => `${h.r.x.slug}/${h.r.id}`));
      deepSearch(query, track, seen, detail.querySelector("#s-deep-res"), deep.querySelector(".deep-st"));
    };
  };
  chipsBox.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-t]");
    if (!b) return;
    track = b.dataset.t || null;
    history.replaceState({ ...(history.state || {}), t: track, y: 0 }, "");
    draw();
  });
  draw();
  if (qNum(query) == null && query.trim().length > 2) byMeaning(query, rows, !hits.length, detail.querySelector("#s-mean"));
  if (st.y != null) detail.scrollTop = st.y;
};

// Typing in the box shows results as you go; only the first keystroke adds a history entry
export let typing;
export const goSearch = () => {
  const query = q.value.trim();
  const onSearch = location.hash.startsWith("#search");
  if (!query && !onSearch) return;
  const hash = `#search/${enc(query)}`;
  if (onSearch) { history.replaceState({ t: (history.state || {}).t }, "", hash); showSearch(query); }
  else location.hash = hash;
};
q.addEventListener("input", () => { clearTimeout(typing); typing = setTimeout(goSearch, 220); loadIndex().catch(() => {}); });
q.addEventListener("focus", () => { loadIndex().catch(() => {}); });

// Opening a result remembers the words, so the note can highlight them
app.pendingQ = null;
detail.addEventListener("click", (e) => {
  const a = e.target.closest("a.hit-link");
  if (a) app.pendingQ = a.dataset.q;
});
// Arrow keys move through results
detail.addEventListener("keydown", (e) => {
  if (!/Arrow(Down|Up)/.test(e.key) || !e.target.matches(".hit-link")) return;
  const links = [...detail.querySelectorAll(".hit-link")];
  const i = links.indexOf(e.target) + (e.key === "ArrowDown" ? 1 : -1);
  if (i < 0) { q.focus(); e.preventDefault(); return; }
  if (links[i]) { links[i].focus(); e.preventDefault(); }
});
