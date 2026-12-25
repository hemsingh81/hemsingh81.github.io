/* Short films, mock interviews and labs: the links to them; the code itself loads when it is needed */
import { FILMS } from "lab/films-list";
import { V, esc, icon, script, bySlug, store, detail } from "lab/core";
import { logDay, comeBack } from "lab/progress";
import { TRACKS, SHELVES } from "lab/courses";

// One film for a whole page ("atl-c08"), or for one question or case on it ("perf-m10-q464": "🚆 Title of the film")
export const films = () => Object.entries(FILMS).map(([id, v]) => {
  const part = bySlug.has(id) ? "" : (id.match(/-(q\d+|case\d+|war\d+)$/) || [""])[0], x = bySlug.get(part ? id.slice(0, -part.length) : id), n = part.replace(/\D/g, "");
  if (!x) return null;
  return { id, x, icon: v.split(" ")[0], title: part ? v.slice(v.indexOf(" ") + 1) : x.title.replace(/^(Ch(apter)?|Case( study)?) \d+ · /, ""), n: +n, min: part[1] === "w" || (!part && / 2$/.test(v)) ? 2 : 3, head: !part ? null : part[1] === "w" ? /^h-(production-)?war-stories/ : part[1] === "q" ? new RegExp(`^h-q${n}-`) : new RegExp(`^h-case-(study-)?${n}-`),
    small: part[1] === "w" ? "Story" : part ? (part[1] === "q" ? "Question " : "Case ") + n : (x.title.match(/^(Ch(apter)?|Case( study)?) \d+/) || ["Film"])[0].replace(/^Ch /, "Chapter "), tab: part[1] === "w" ? { id: "war", title: "War stories" } : part[1] === "q" ? { id: "interview", title: "Interview prep" } : x.track };
}).filter(Boolean);
// The row of films on the home page: one course at a time; the films of all interview pages share one tab
export const filmRow = (id) => {
  const xs = films(), at = (t) => t.id === "war" ? 100 : t.id === "interview" ? 99 : SHELVES.findIndex((s) => s.id === t.shelf) + TRACKS.indexOf(t) / 1000, ts = [...new Map(xs.map((f) => [f.tab.id, f.tab])).values()].sort((a, b) => at(a) - at(b)), on = ts.find((t) => t.id === id) || ts[0], name = (t) => esc(t.title.replace(/^The /, ""));
  return `<div class="film-tabs">${ts.map((t) => `<button type="button" data-films="${t.id}" aria-pressed="${t === on}">${name(t)} <em>${xs.filter((f) => f.tab.id === t.id).length}</em></button>`).join("")}</div>
        <div class="film-row" tabindex="0" role="region" aria-label="Short films: ${name(on)}">${xs.filter((f) => f.tab.id === on.id).sort((a, b) => TRACKS.indexOf(a.x.track) - TRACKS.indexOf(b.x.track) || a.x.track.topics.indexOf(a.x) - b.x.track.topics.indexOf(b.x) || a.n - b.n).map((f) => `<a class="film-card" href="#${f.x.slug}" data-film="${f.id}"><i aria-hidden="true">${f.icon}</i><b>${esc(f.title)}</b><small>▶ ${f.min} min · ${esc(on.id === "interview" || on.id === "war" ? f.x.track.title.replace(/^The /, "") : f.small)}</small></a>`).join("")}</div>`;
};
// "Watch the film": below the head of the page, or below the heading of its question
export const filmButtons = (x, pane, prose) => {
  films().filter((f) => f.x === x).forEach((f) => {
    const at = f.head ? [...prose.querySelectorAll("h2, h3")].find((h) => f.head.test(h.id)) : pane.querySelector(".note-head");
    if (at) at.insertAdjacentHTML("afterend", `<button type="button" class="film-btn" data-slug="${f.id}"><i aria-hidden="true">▶</i><b>Watch the film <em>${f.min} min</em></b><span>${f.min === 2 && !f.head ? "The idea of this chapter, told at the tea stall, with one decision for you." : f.min === 2 ? `“${esc(f.title)}”: one of these stories, told at the tea stall, with one decision for you.` : f.head ? `This ${f.small.split(" ")[0].toLowerCase()} as a short story, with one decision for you. It shows the answer.` : "The whole story, with one decision for you. It shows the ending."}</span></button>`);
  });
  const b = filmNext && pane.querySelector(`.film-btn[data-slug="${filmNext}"]`); filmNext = "";
  if (b) { b.scrollIntoView({ block: "center" }); b.click(); }
};
document.addEventListener("click", (e) => { const b = e.target.closest("[data-films]"); if (b) { const s = b.closest("section"), h = s.querySelector("h2").outerHTML + s.querySelector(".ov-sub").outerHTML; s.innerHTML = h + filmRow(b.dataset.films); s.querySelector(`[data-films="${b.dataset.films}"]`).focus({ preventScroll: true }); } });
let filmNext = "";                                   // a film card on the home page: open the chapter, then its film
// Mock interviews and labs (practice.js) are loaded when a page needs them
let practiceP = null;
export const practice = () => practiceP || (practiceP = (async () => {
  window.LabPracticeKit = { seeIt: (...a) => import("lab/see-it").then((m) => m.seeIt(...a)).catch(() => {}), learnFirst: async (id, n) => { const m = await import("lab/learn-first"), t = await m.teachOf(id); return t ? m.firstLine((t.q || {})[n]) : ""; }, esc, icon, store, detail, bySlug, V, logDay, comeBack };
  await script("js/extra/practice.js"); return window.LabPractice;
})().catch((e) => { practiceP = null; throw e; }));
document.addEventListener("click", (e) => { const a = e.target.closest(".film-card"); if (a) filmNext = a.dataset.film; });
document.addEventListener("click", async (e) => {
  const b = e.target.closest(".film-btn"); if (!b || b.disabled) return;
  b.disabled = true;
  try { if (!window.LabFilm) await script("js/extra/film.js"); if (!window.LabFilm.films[b.dataset.slug]) await script(`films/${b.dataset.slug}.js`); window.LabFilm.open(b.dataset.slug, (bySlug.get(b.dataset.slug) || films().find((f) => f.id === b.dataset.slug)).title); }
  catch (err) { b.querySelector("span").textContent = "The film couldn't be loaded. Please try again."; }
  b.disabled = false;
});
