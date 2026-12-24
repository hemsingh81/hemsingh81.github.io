/* My learning (#me) */
import { app } from "lab/state";
import { esc, icon, bySlug, store, detail, share, notes, plural } from "lab/core";
import { isRead, chapters, doneIn, markTree, setRead, lastOpen, days, dayKey, stateOf, cards, dueCards, saveCards, lessonText, allLessons, mergeLessons } from "lab/progress";
import { practice } from "lab/extras";
import { picked } from "lab/story";
import { rates, saveMarks, openAsks, hideBar, flash } from "lab/highlights";
import { TRACKS, SHELVES } from "lab/courses";

/* ---------- My learning ---------- */
const claudeText = (list) => {
  const by = new Map();
  list.forEach((m) => { if (!by.has(m.s)) by.set(m.s, []); by.get(m.s).push(m); });
  let out = `Please give me a fuller explanation of these places in my Learning Lab (repo theHemSingh, learning/notes). For each one, expand the explanation in place: plain English first, an analogy, a small worked example or diagram where it helps, then link to deeper material. Keep the page's style and facts rules.\n`;
  by.forEach((ms, slug) => {
    const x = bySlug.get(slug);
    out += `\n## ${x ? x.title : slug} (learning/notes/${slug}.md)\n`;
    ms.forEach((m) => {
      out += `- Section: "${m.secT}"${m.sec ? ` (#${slug}/${m.sec})` : ""}\n`;
      if (m.q) out += `  Passage: "${m.q}"\n`; else out += `  The whole section\n`;
      if (m.n) out += `  My question: ${m.n}\n`;
    });
  });
  const lost = Object.entries(rates).filter(([s, v]) => v === 1 && bySlug.has(s)).map(([s]) => s);
  if (lost.length) out += `\nPages I rated "Lost me" overall: ${lost.map((s) => `${bySlug.get(s).title} (${s})`).join("; ")}\n`;
  return out;
};
const copyText = async (t) => {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) {
    const ta = document.createElement("textarea"); ta.value = t; document.body.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand("copy"); } catch (e2) { /* ignore */ }
    ta.remove(); return ok;
  }
};
const streak = () => {
  let n = 0; const d = new Date();
  if (!days[dayKey(d)]) d.setDate(d.getDate() - 1);
  while (days[dayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
  return n;
};
let meFilter = "all";
const meOpen = new Set();                        // modules left open on My learning
const continueHtml = () => {
  const open = lastOpen();
  const card = ([slug, v], main) => {
    const x = bySlug.get(slug);
    return `<a class="cont ${x.track.tone}${main ? " main" : ""}" href="#${slug}" data-resume="${v.p}"><span class="cont-t">${icon(x.track.icon)}<span><small>${esc(x.track.title)}</small>${esc(x.title)}${v.p >= 0.97 ? "<i>You reached the end. Open it to mark it done.</i>" : v.h ? `<i>Stopped at: ${esc(v.h)}</i>` : ""}</span></span>
      <span class="cont-p"><i style="width:${Math.round(v.p * 100)}%"></i></span><em>${lessonText(slug) || Math.round(v.p * 100) + "%"} · ${v.p >= 0.97 ? "Open" : "Continue"} ›</em></a>`;
  };
  if (open.length) return `<div class="cont-list">${open.slice(0, 4).map((e, i) => card(e, !i)).join("")}</div>`;
  // Nothing half-read: offer the next chapter of the module you last finished something in
  const last = Object.entries(app.readSet).filter(([s]) => bySlug.has(s)).sort((a, b) => b[1] - a[1])[0];
  const nx = last && chapters(bySlug.get(last[0]).track).find((z) => !isRead(z.slug));
  return nx ? `<div class="cont-list"><a class="cont main ${nx.track.tone}" href="#${nx.slug}"><span class="cont-t">${icon(nx.track.icon)}<span><small>Next in ${esc(nx.track.title)}</small>${esc(nx.title)}</span></span><span></span><em>Start ›</em></a></div>`
    : `<p class="empty-note">Open any chapter and it will wait for you here. <a href="#">Pick a reading path</a>.</p>`;
};
const moduleHtml = (t) => {
  const all_ = chapters(t), r = doneIn(t);
  const list = all_.filter((z) => meFilter === "all" || stateOf(z) === meFilter);
  if (!list.length) return "";
  const next = all_.find((z) => stateOf(z) === "doing") || all_.find((z) => !isRead(z.slug));
  let group = null;
  return `<details class="mod ${t.tone}${r === all_.length ? " full" : ""}" data-mod="${t.id}"${meOpen.has(t.id) ? " open" : ""}>
    <summary>${icon(t.icon)}<span class="mod-t">${esc(t.title)}<small>${r === all_.length ? "All done" : `Next: ${esc(next.title)}`}</small></span>
      <i class="mod-bar"><b style="width:${share(r, all_.length)}%"></b></i><em>${r}/${all_.length}</em></summary>
    <div class="mod-body">
      <div class="mod-act">${next ? `<a class="btn-go" href="#${next.slug}"${app.pos[next.slug] ? ` data-resume="${app.pos[next.slug].p}"` : ""}>${r || app.pos[next.slug] ? "Continue" : "Start"} ›</a>` : ""}
        ${r < all_.length ? `<button type="button" data-all="${t.id}">Mark all done</button>` : ""}${r ? `<button type="button" data-none="${t.id}">Clear module</button>` : ""}</div>
      <ul>${list.map((z) => {
        const head = z.group && z.group !== group ? `<li class="ch-group">${esc((group = z.group))}</li>` : "";
        const v = app.pos[z.slug], st = stateOf(z);
        return `${head}<li class="ch ${st}"><label><input type="checkbox" data-done="${z.slug}"${st === "done" ? " checked" : ""}><span class="sr">Done</span></label>
          <a href="#${z.slug}"${st === "doing" ? ` data-resume="${v.p}"` : ""}>${esc(z.title)}</a>
          <em>${st === "done" ? "Done" : st === "doing" ? `In progress · ${Math.round(v.p * 100)}%` : ""}</em></li>`;
      }).join("")}</ul>
    </div></details>`;
};
const trackerHtml = () => {
  const count = (k) => notes.filter((z) => stateOf(z) === k).length;
  const tabs = [["all", "All", notes.length], ["doing", "In progress", count("doing")], ["todo", "Not started", count("todo")], ["done", "Done", count("done")]];
  const body = SHELVES.map((sh) => {
    const mods = TRACKS.filter((t) => t.shelf === sh.id && chapters(t).length).map(moduleHtml).join("");
    return mods ? `<h3 class="mod-shelf">${esc(sh.title)}</h3>${mods}` : "";
  }).join("");
  return `<div class="me-filter" role="group" aria-label="Show chapters">${tabs.map(([k, l, n]) => `<button type="button" data-f="${k}" aria-pressed="${meFilter === k}">${l} <em>${n}</em></button>`).join("")}</div>
    ${body || `<p class="empty-note">No chapters here yet.</p>`}`;
};
const wireTracker = (pane) => {
  pane.querySelectorAll("[data-resume]").forEach((a) => a.addEventListener("click", () => { app.resumeP = +a.dataset.resume; }));
  const redraw = (focus) => {
    const y = detail.scrollTop; showMe(); detail.scrollTop = y;
    const el = focus && detail.querySelector(focus); if (el) el.focus({ preventScroll: true });
  };
  pane.querySelectorAll(".mod").forEach((d) => d.addEventListener("toggle", () => { if (d.open) meOpen.add(d.dataset.mod); else meOpen.delete(d.dataset.mod); }));
  pane.querySelectorAll("[data-f]").forEach((b) => b.addEventListener("click", () => { meFilter = b.dataset.f; redraw(`[data-f="${meFilter}"]`); }));
  pane.querySelectorAll("[data-done]").forEach((c) => c.addEventListener("change", () => { setRead(c.dataset.done, c.checked); redraw(`[data-done="${c.dataset.done}"]`); }));
  pane.querySelectorAll("[data-all], [data-none]").forEach((b) => b.addEventListener("click", () => {
    const on = "all" in b.dataset, t = TRACKS.find((z) => z.id === (b.dataset.all || b.dataset.none));
    if (!confirm(`${on ? "Mark every chapter done" : "Clear all done ticks"} in “${t.title}”?`)) return;
    chapters(t).forEach((z) => { if (on) { if (!isRead(z.slug)) app.readSet[z.slug] = Date.now(); } else delete app.readSet[z.slug]; });
    store.set("lab-read", app.readSet); markTree(); redraw();
  }));
};
export const showMe = () => {
  app.shown = null; hideBar();
  document.title = "My learning | Learning Lab";
  const read = notes.filter((x) => isRead(x.slug));
  const asks = openAsks(), doneAsks = app.marks.filter((m) => m.k === "ask" && m.done);
  const hls = app.marks.filter((m) => m.k !== "ask");
  const week = new Set(); for (let i = 0; i < 7; i++) { const d = new Date(); d.setDate(d.getDate() - i); (days[dayKey(d)] || []).forEach((s) => week.add(s)); }
  // 12-week activity grid, Monday first
  const cells = []; const end = new Date(); const start = new Date(); start.setDate(end.getDate() - 83 - ((end.getDay() + 6) % 7));
  for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) { const n = (days[dayKey(d)] || []).length; cells.push(`<i class="l${n ? Math.min(4, Math.ceil(n / 2)) : 0}" title="${dayKey(d)}: ${n} page${n === 1 ? "" : "s"}"></i>`); }
  const markItem = (m) => {
    const x = bySlug.get(m.s);
    return `<li data-id="${m.id}"><a class="mi-where" href="#${m.s}${m.sec ? "/" + m.sec : ""}"><small>${esc(x ? x.track.title : "")} · ${esc(x ? x.title : m.s)}</small>${esc(m.secT)}</a>
      ${m.q ? `<blockquote>${esc(m.q)}</blockquote>` : `<p class="mi-whole">The whole section</p>`}
      ${m.n ? `<p class="mi-note">${esc(m.n)}</p>` : ""}
      <div class="mi-act">${m.k === "ask" ? `<button type="button" data-a="done">${m.done ? "Reopen" : "✓ Explained"}</button>` : ""}<button type="button" data-a="del">Remove</button></div></li>`;
  };
  const rated = Object.entries(rates).filter(([s]) => bySlug.has(s));
  detail.innerHTML = `
    <div class="pane me-pane">
      <p class="crumb">${icon("cap")}Your progress</p>
      <h1>My learning</h1>
      <p class="lead">Carry on where you stopped, and tick chapters as you finish them. It's saved in this browser only; use Backup at the bottom to move it to another device.</p>
      <div class="lab-stats">
        <div><b>${read.length}</b>of ${notes.length} chapters done</div><div><b>${streak()}</b>day streak</div>
        <div><b>${week.size}</b>${week.size === 1 ? "page" : "pages"} this week</div><div><b>${asks.length}</b>open ${asks.length === 1 ? "ask" : "asks"}</div><div><b>${hls.length}</b>${hls.length === 1 ? "highlight or note" : "highlights and notes"}</div>
        ${picked("d").length ? `<div><b>${picked("d").filter((v) => v.dr).length}/${picked("d").length}</b>good decisions</div>` : ""}${picked("g").length ? `<div><b>${picked("g").filter((v) => v.gr).length}/${picked("g").length}</b>right guesses</div>` : ""}
      </div>
      <div class="me-total"><i><b style="width:${share(read.length, notes.length)}%"></b></i><em>${read.length && !share(read.length, notes.length) ? "&lt;1" : share(read.length, notes.length)}% of everything</em></div>
      <section class="ov-sec"><h2>Continue learning</h2>${continueHtml()}</section>
      <section class="ov-sec"><h2>Practise today</h2><p class="ov-sub">${dueCards().length ? `${plural(dueCards().length, "question")} to repeat today.` : read.length ? "Five questions from chapters you've done." : "Five questions from any module you choose."} It takes about 10 minutes.</p>
        <div class="me-tools"><a class="btn-go" href="#practise">Practise ›</a></div></section>
      <section class="ov-sec"><h2>Speak and build</h2><p class="ov-sub">Answer an interviewer aloud, or repair something in the browser.</p>
        <div class="me-tools"><a class="btn-go" href="#mock">Mock interviews<span data-px="mock"></span> ›</a><a class="btn-go" href="#labs">Hands-on labs<span data-px="labs"></span> ›</a></div></section>
      <section class="ov-sec"><h2>Your modules</h2><p class="ov-sub">Open a module and tick each chapter you finish.</p>${trackerHtml()}</section>
      <section class="ov-sec"><h2>Last 12 weeks</h2><div class="heat">${cells.join("")}</div></section>
      <section class="ov-sec" id="asks"><h2>Needs more explanation</h2>
        <p class="ov-sub">Select any sentence in a note and choose <b>Explain more</b>, or press the <span class="sec-ask demo"></span> next to a heading. Then copy the list into a chat with Claude to get those places expanded.</p>
        ${asks.length ? `<div class="me-tools"><button type="button" class="btn-go" data-a="copy">Copy for Claude</button></div><ul class="mark-list">${asks.map(markItem).join("")}</ul>` : `<p class="empty-note">Nothing flagged yet.</p>`}
        ${doneAsks.length ? `<details class="me-more"><summary>Explained already (${doneAsks.length})</summary><ul class="mark-list">${doneAsks.map(markItem).join("")}</ul></details>` : ""}
      </section>
      ${rated.length ? `<section class="ov-sec"><h2>How pages landed</h2><div class="rated">${[[1, "Lost me"], [2, "Mostly"], [3, "Got it"]].map(([v, l]) => {
        const ps = rated.filter(([, r]) => r === v); return ps.length ? `<div><h3>${l} <em>${ps.length}</em></h3>${ps.map(([s]) => `<a href="#${s}">${esc(bySlug.get(s).title)}</a>`).join("")}</div>` : "";
      }).join("")}</div></section>` : ""}
      <section class="ov-sec"><h2>Highlights and notes</h2>${hls.length ? `<ul class="mark-list">${hls.slice().reverse().map(markItem).join("")}</ul>` : `<p class="empty-note">Select text in any note and choose Highlight or Note.</p>`}</section>
      <section class="ov-sec"><h2>Reminders</h2><label class="px-opt"><input type="checkbox" data-rest${store.get("lab-rest", 1) ? " checked" : ""}> <span><b>Remind me to stand up</b>After 25 minutes of learning.</span></label></section>
      <section class="ov-sec"><h2>Backup and other devices</h2>
        <p class="ov-sub">Export here and import on your phone or another browser. Importing merges; nothing is lost.</p>
        <div class="me-tools"><button type="button" data-a="export">Export my learning</button><label class="file-btn">Import<input type="file" accept="application/json" hidden></label></div></section>
    </div>`;
  const pane = detail.querySelector(".me-pane");
  wireTracker(pane);
  const rm = pane.querySelector("[data-rest]"); if (rm) rm.addEventListener("change", () => store.set("lab-rest", rm.checked ? 1 : 0));
  practice().then((p) => p.counts()).then((n) => pane.querySelectorAll("[data-px]").forEach((e) => { const [a, b] = n[e.dataset.px]; e.textContent = ` ${a}/${b}`; })).catch(() => {});
  pane.querySelectorAll(".mark-list li button").forEach((b) => b.addEventListener("click", () => {
    const id = b.closest("li").dataset.id, m = app.marks.find((z) => z.id === id);
    if (!m) return;
    if (b.dataset.a === "del") app.marks = app.marks.filter((z) => z.id !== id); else m.done = !m.done;
    saveMarks(); const y = detail.scrollTop; showMe(); detail.scrollTop = y;
  }));
  const cp = pane.querySelector('[data-a="copy"]');
  if (cp) cp.addEventListener("click", async () => flash((await copyText(claudeText(openAsks()))) ? "Copied. Paste it into a chat with Claude." : "Couldn't copy; try again."));
  pane.querySelector('[data-a="export"]').addEventListener("click", async () => {
    const practised = await practice().then((p) => p.backup()).catch(() => undefined);
    const data = { v: 1, practised, at: new Date().toISOString(), read: app.readSet, pos: app.pos, recent: app.recent, marks: app.marks, rates, days, picks: app.picks, cards, lessons: allLessons(), path: store.get("lab-path", null) };
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: "application/json" }));
    a.download = `learning-lab-${dayKey()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  pane.querySelector(".file-btn input").addEventListener("change", async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      Object.entries(d.read || {}).forEach(([k, v]) => { app.readSet[k] = Math.max(app.readSet[k] || 0, v); });
      Object.entries(d.pos || {}).forEach(([k, v]) => { if (v && (!app.pos[k] || v.t > app.pos[k].t)) app.pos[k] = v; });
      store.set("lab-pos", app.pos);
      app.picks = { ...(d.picks || {}), ...app.picks }; store.set("lab-picks", app.picks);
      Object.entries(d.cards || {}).forEach(([k, v]) => { if (v && v.t && (!cards[k] || v.t > cards[k].t)) cards[k] = v; }); saveCards();
      const ids = new Set(app.marks.map((m) => m.id)); (d.marks || []).forEach((m) => { if (m && m.id && m.s && !ids.has(m.id)) app.marks.push(m); });
      Object.entries(d.rates || {}).forEach(([k, v]) => { if (!(k in rates)) rates[k] = v; });
      Object.entries(d.days || {}).forEach(([k, v]) => { days[k] = [...new Set([...(days[k] || []), ...v])]; });
      mergeLessons(d.lessons);
      if (d.practised) (await practice()).merge(d.practised);
      store.set("lab-read", app.readSet); store.set("lab-rate", rates); store.set("lab-days", days); saveMarks(); markTree();
      flash("Imported and merged."); showMe();
    } catch (err) { flash("That file isn't a Learning Lab export."); }
  });
};
