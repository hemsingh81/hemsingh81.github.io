/* Your progress, kept in this browser only: chapters done, reading place, days, question cards */
import { app } from "lab/state";
import { bySlug, store, tree, notes } from "lab/core";
import { TRACKS, PATHS } from "lab/courses";

app.readSet = store.get("lab-read", {});        // slug -> time it was read
app.recent = store.get("lab-recent", []);       // [{ s: slug, p: 0..1 scrolled, t: time }]
export const isRead = (slug) => !!app.readSet[slug];       // "done": only ever set by you
app.pos = store.get("lab-pos", null);           // slug -> { p: 0..1, h: heading you stopped at, t: time }
if (!app.pos) app.pos = Object.fromEntries(app.recent.map((r) => [r.s, { p: r.p, h: "", t: r.t }]));
export const chapters = (t) => t.topics.filter((z) => z.md);
export const doneIn = (t) => chapters(t).filter((z) => isRead(z.slug)).length;
export const paths = PATHS.map((p) => ({ ...p, steps: p.steps.filter((x) => bySlug.has(x)) })).filter((p) => p.steps.length);
export const pathById = new Map(paths.map((p) => [p.id, p]));
export const markTree = () => {
  tree.querySelectorAll("a[data-slug]").forEach((a) => a.classList.toggle("read", isRead(a.dataset.slug)));
  tree.querySelectorAll("[data-tick]").forEach((t) => {
    const on = isRead(t.dataset.tick);
    t.setAttribute("aria-pressed", on);
    t.title = on ? "Done. Click to mark as not done" : "Mark as done";
  });
  tree.querySelectorAll(".grp").forEach((g) => {
    const t = TRACKS.find((z) => z.id === g.dataset.track), r = doneIn(t);
    g.querySelector(":scope > summary em").textContent = r ? `${r}/${chapters(t).length}` : t.topics.length;
  });
};
// Keep every "done" button on the open page in step
export const syncDone = () => {
  if (!app.shown) return;
  const on = isRead(app.shown);
  document.querySelectorAll(".read-btn, .done-big").forEach((b) => {
    b.classList.toggle("on", on);
    b.textContent = on ? (b.classList.contains("done-big") ? "✓ Done · click to undo" : "✓ Done") : "Mark as done";
  });
};
export const setRead = (slug, on) => {
  if (on) { app.readSet[slug] = Date.now(); logDay(slug); } else delete app.readSet[slug];
  store.set("lab-read", app.readSet);
  markTree();
  syncDone();
  document.dispatchEvent(new Event("lab-done"));
};
export const touch = (slug, p, h, f) => {
  const t = Date.now();
  app.recent = [{ s: slug, p, t }, ...app.recent.filter((r) => r.s !== slug)].slice(0, 8);
  app.pos[slug] = { p, h, f, t };                   // f: how far down in the open part
  logDay(slug);
  store.set("lab-recent", app.recent);
  store.set("lab-pos", app.pos);
};
// The chapter you were on last and have not finished
export const lastOpen = () => Object.entries(app.pos).filter(([s, v]) => bySlug.has(s) && !isRead(s) && v.p > 0.02).sort((a, b) => b[1].t - a[1].t);
export const nextUnread = (p) => p.steps.find((x) => !isRead(x)) || p.steps[0];
app.resumeP = null;                             // set when "Resume" is clicked
export let days = store.get("lab-days", {});       // "YYYY-MM-DD" -> [slugs opened or read that day]
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export function logDay(slug) {
  const k = dayKey();
  const list = days[k] || (days[k] = []);
  if (!list.includes(slug)) { list.push(slug); store.set("lab-days", days); }
}
export const stateOf = (z) => (isRead(z.slug) ? "done" : app.pos[z.slug] && app.pos[z.slug].p > 0.02 ? "doing" : "todo");
export let cards = store.get("lab-cards", {});
export const dayNo = () => { const d = new Date(); return Math.floor((d - d.getTimezoneOffset() * 6e4) / 864e5); };
export const slugOf = (k) => k.split("~")[0];
export const hashOf = (text) => { let h = 2166136261; for (const c of text.toLowerCase().replace(/[^a-z0-9]/g, "")) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h.toString(36); };
export const wakeKey = (slug, q) => `${slug}~wake-${hashOf(q)}`, isWake = (k) => k.includes("~wake-");      // a "Keep me awake" question that you missed while listening
export const isMock = (s) => s.startsWith("mi-");       // a question from a mock interview, not from a chapter
const sources = {
  done: () => notes.filter((x) => isRead(x.slug)),
  open: () => notes.filter((x) => stateOf(x) === "doing"),
  all: () => notes,
};
export const pool = (src) => (sources[src] ? sources[src]() : notes.filter((x) => x.track.id === src));
export const dueCards = (src = "done") => {
  const inSrc = src === "done" ? null : new Set(pool(src).map((x) => x.slug));
  return Object.entries(cards).filter(([k, c]) => c.d <= dayNo() && (isMock(slugOf(k)) ? !inSrc || src === "all" : bySlug.has(slugOf(k)) && (!inSrc || inSrc.has(slugOf(k))))).sort((a, b) => a[1].d - b[1].d).map(([k]) => k);
};
export const pracBadge = () => { const b = document.getElementById("prac-badge"), n = dueCards().length; if (b) b.textContent = n ? `${n} to repeat` : ""; };
export const saveCards = () => { store.set("lab-cards", cards); pracBadge(); };
export const comeBack = (k, more) => { cards[k] = { ...more, b: 0, d: dayNo() + 1, t: Date.now() }; saveCards(); };      // ask this question again tomorrow

/* ---------- Lessons: page -> { n: how many, at: the open one, done: [finished ones] }, each by the name of its start ---------- */
const lessonLog = store.get("lab-lessons", {});
export const lessonLogOf = (slug) => lessonLog[slug] || { n: 0, at: null, done: [] };
export const keepLesson = (slug, change) => { lessonLog[slug] = { ...lessonLogOf(slug), ...change }; store.set("lab-lessons", lessonLog); markTree(); };
export const tickLesson = (slug, id, on = true) => {
  const done = lessonLogOf(slug).done.filter((d) => d !== id); if (on) done.push(id);
  keepLesson(slug, { done }); if (on) logDay(slug);
};
export const allLessons = () => lessonLog;
export const mergeLessons = (from = {}) => { Object.entries(from).forEach(([s, l]) => { const mine = lessonLogOf(s); if (l && Array.isArray(l.done)) lessonLog[s] = { n: mine.n || l.n || 0, at: mine.at ?? l.at ?? null, done: [...new Set([...mine.done, ...l.done])] }; }); store.set("lab-lessons", lessonLog); };
export const forgetLessons = () => { Object.keys(lessonLog).forEach((s) => delete lessonLog[s]); store.set("lab-lessons", lessonLog); };
// "Lesson 3 of 5" for the lists; empty when the chapter wasn't started
export const lessonText = (slug) => { const l = lessonLogOf(slug); return l.n && (l.done.length || l.at) && !isRead(slug) ? `${l.done.length} of ${l.n} lessons` : ""; };
