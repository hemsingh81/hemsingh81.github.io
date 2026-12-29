/* Voice control: does what was understood (commands.js). Each action gives back
   t: the words to show · ask: it listens again, without "Hey" · stay: the lesson doesn't go on by itself · bad: it didn't work */
import { bySlug, all, detail, showMenu, menuShown, isCv, V } from "lab/core";
import { isRead, setRead } from "lab/progress";
import { cfg, save } from "lab/voice-settings";
import { NATURAL } from "lab/voices";
import { bestOf, nearest, useNames } from "lab/commands";
import { TRACKS } from "lab/courses";
import { ready as hindiReady } from "lab/hinglish";
import { TOPIC, explains, talks, explanation, oneOnly, talk, codeTalk } from "lab/page-script";
import { LabStudy, openLesson } from "lab/lesson-page";
import { addMark } from "lab/highlights";
import { rest } from "lab/breaks";
import { viewer } from "lab/viewer";
import { enc } from "lab/search";
import * as P from "lab/player";
import { letters } from "lab/letters";
import { shared } from "lab/voice-state";
import { reveal } from "lab/follow";
import { tell, entryFor, elsewhere, anywhere, learn, says, isName, CLOSE, interviewItems, nameOf, pickQuiz, again, missed } from "lab/ask";
import * as Talks from "lab/talks";

const $ = (s) => document.querySelector(s), press = (s) => { const b = $(s); if (!b || b.disabled) return false; b.click(); return true; };
const until = async (ok, ms = 6000) => { const t = Date.now(); while (Date.now() - t < ms) { const v = ok(); if (v) return v; await new Promise((r) => setTimeout(r, 60)); } return null; };
const page = () => bySlug.get(location.hash.slice(1).split("/")[0]);
const prose = () => detail.querySelector(".prose"), ready = () => { const p = prose(); return p && p.querySelector(":scope > :not(.note-loading)") ? p : null; };
const name = (h) => { const c = h.cloneNode(true); c.querySelectorAll("button").forEach((b) => b.remove()); return c.textContent.trim(); };
const short = (x) => x.title.replace(/^(Ch(apter)?|Case( study)?|Module) \d+ · /, "");
const mins = (s) => { const m = Math.round(s / 60); return m < 1 ? "less than a minute" : m === 1 ? "1 minute" : `${m} minutes`; };
const quote = (s) => `“${s.length > 70 ? s.slice(0, 68).replace(/\s+\S*$/, "") + "…" : s}”`;
const no = (t, more) => ({ t, bad: true, ...more });

// Goes to another page. play: the lesson was playing, so the voice goes on there
const visit = async (hash, play, t) => {
  leave(); const was = location.hash; if (was !== hash) location.hash = hash;
  if (play) { await until(() => (was === hash || !P.pane || P.pane.isConnected) && ready() && detail.querySelector(".listen-btn")); await new Promise((r) => setTimeout(r, 350)); LabReader.open(); }
  return { t, stay: true };
};
const readFrom = (h) => { const r = document.createRange(); r.selectNodeContents(h); r.collapse(true); LabReader.from(r); };
const chapterBy = (d) => { const x = page(); if (!x) return null; const list = x.track.topics.filter((t) => t.md); return list[list.indexOf(x) + d]; };
const lessonTo = (k, on) => { const m = openLesson(); m.open(k); if (on) LabReader.open(); return { t: `Lesson ${m.k + 1}: ${m.parts[m.k].name}`, stay: true }; };
// The topic that is read or on the screen: the nearest heading that has what we need
const headNow = (has) => {
  const m = openLesson(), p = prose(); if (!p) return null;
  const hs = [...p.querySelectorAll("h2, h3")], h = m && m.sec; let k = h ? hs.indexOf(h) : -1;
  if (k < 0) { const top = detail.getBoundingClientRect().top + 160; hs.forEach((x, j) => { const r = x.getBoundingClientRect(); if (r.height && r.top < top) k = j; }); if (k < 0) k = hs.findIndex((x) => x.getBoundingClientRect().height); }
  for (let j = k; j >= 0; j--) if (has(hs[j])) return hs[j];
  return hs.slice(k + 1).find(has) || null;
};
let common = null;
const keywords = async () => { const p = prose(); if (p && p.words) return p.words; common = common || fetch(`explain/keywords/common.json?v=${V}`).then((r) => (r.ok ? r.json() : {})).catch(() => ({})); return common; };
const EG = /\b(example|imagine|think of|picture this|suppose|like when)\b/i;
let spot = null;                                     // the lesson that was left for a search, and if it was playing
const leave = () => { P.home(true); if (P.state !== "stop") P.keepPlace(); };
const results = () => [...detail.querySelectorAll(".hit-link")];

// Everything on the screen that can be pressed, with its name
const PRESS = "a[href], button, summary, select, input:not([type=hidden]), [role=button], [role=tab]";
const pressable = () => {
  const over = [viewer, $("dialog[open]"), $(".film:not([hidden])")].find((x) => x && !x.hidden), seen = [];
  document.querySelectorAll(PRESS).forEach((e) => {
    if (e.disabled || e.closest(".ear, [hidden], [aria-hidden=true]") || over && !over.contains(e)) return;
    const r = e.getBoundingClientRect(); if (r.width < 6 || r.height < 6 || r.bottom < 4 || r.right < 4 || r.top > innerHeight - 4 || r.left > innerWidth - 4) return;
    const x = Math.min(innerWidth - 2, Math.max(1, r.left + r.width / 2)), y = Math.min(innerHeight - 2, Math.max(1, r.top + r.height / 2)), at = document.elementsFromPoint(x, y).find((q) => !q.closest(".ear, .ear-glow, .ear-nums")); if (!at || !(e.contains(at) || at.contains(e))) return;
    seen.push({ e, r, t: (e.getAttribute("aria-label") || e.textContent.trim() || e.title || e.placeholder || "").replace(/\s+/g, " ").slice(0, 80) });
  });
  return seen;
};
const tags = document.createElement("div"); tags.className = "ear-nums"; tags.setAttribute("aria-hidden", "true"); document.body.append(tags);
let marked = [], numT;
const noNumbers = () => { clearTimeout(numT); marked = []; tags.innerHTML = ""; };
const putNumbers = () => { marked = pressable().slice(0, 99); tags.innerHTML = marked.map(({ r }, k) => `<b style="left:${Math.max(2, r.left - 6)}px;top:${Math.max(2, r.top - 8)}px">${k + 1}</b>`).join(""); clearTimeout(numT); numT = setTimeout(noNumbers, 45000); return marked.length; };
let scrollT; addEventListener("scroll", () => { if (marked.length) { clearTimeout(scrollT); scrollT = setTimeout(() => { if (marked.length) putNumbers(); }, 200); } }, true); addEventListener("resize", noNumbers); addEventListener("hashchange", noNumbers);
const RISKY = /\b(delete|remove|clear|reset|erase|forget)\b/i;
const pressIt = ({ e, t }, sure) => {
  if (e.matches("[type=password]")) return no("Please type a password yourself");
  if (RISKY.test(t) && !sure) return no(`Really press ${quote(t)}? Say “yes”`, { ask: true, stay: true, offer: { do: "press", q: t, sure: true } });
  noNumbers(); if (e.matches("input:not([type=checkbox]):not([type=radio]):not([type=range]), select")) e.focus(); else e.click(); return { t: t ? `Pressed: ${quote(t)}` : "Pressed" };
};
// The page moves by itself while you read
let rolling = 0;
const away = (ms) => { shared.look = shared.hold = Date.now() + ms; };          // you want to see another place: the voice doesn't pull the page back at once
const roll = (on) => { cancelAnimationFrame(rolling); rolling = 0; if (!on) return; let last = performance.now(), y = detail.scrollTop; const step = (now) => { away(2000); y += (now - last) * 0.035; last = now; if (Math.abs(detail.scrollTop - y) > 60) y = detail.scrollTop; detail.scrollTop = y; if (detail.scrollTop + detail.clientHeight >= detail.scrollHeight - 2) { rolling = 0; return; } rolling = requestAnimationFrame(step); }; rolling = requestAnimationFrame(step); };
// How everything was before the last command, for "undo"
const now = () => ({ lesson: (openLesson() || {}).k, state: P.state, hash: location.hash, top: detail.scrollTop, say: (P.items[P.i] || {}).say, i: P.i, solo: P.solo, speed: cfg.speed, vol: cfg.vol, voice: cfg.voice, theme: document.documentElement.dataset.theme, menu: menuShown(), focus: document.body.classList.contains("focus") });
let old = null, last = null;
useNames(() => { const p = prose(), m = openLesson(); return [...(p ? [...p.querySelectorAll("h2, h3")].map(name) : []), ...(m ? m.parts.map((x) => x.name) : [])]; });

// Never leave the lesson only because a word was heard wrongly: ask first
// A name for the voice and the screen. The answer begins with "I think you mean ..." when the page changed what it heard
const spell = (n) => n.replace(/([a-z])([A-Z][a-z])/g, "$1 $2").replace(/-/g, " ");
const heard = ({ meant: m, yes }) => { if (!m) return ""; if (yes) { learn(m); return ""; } return m.d < 0 ? "" : `I think you mean ${spell(m.name)}. `; };
const offer = (q) => no(`I find nothing about ${quote(q)} here. Say “yes” to search the whole Lab`, { ask: true, offer: q, stay: true });

// Speaks something of the page itself, with the voices of the lesson; end: what to do after it.
// Where the lesson can't speak (a film, no voices chosen yet) the voice of the device does it
export const speakIt = (text, role, end) => {
  const h = headNow(() => true); if (h && P.aside(() => talk(h, text, { gap: 0.3, role }), false, end)) return;
  if (!window.speechSynthesis) return setTimeout(end, 1500);
  const u = new SpeechSynthesisUtterance(letters(text.replace(/[“”]/g, ""), "A")); let done = false; const ok = () => { if (!done) { done = true; end(); } };
  u.rate = Math.min(1.2, cfg.speed || 1); u.lang = "en-GB"; u.onend = u.onerror = ok; setTimeout(ok, 4000 + text.length * 110); speechSynthesis.cancel(); speechSynthesis.speak(u);
};

// Where an answer stands, when it isn't on this page
const placeOf = (e) => {
  const x = e.slug && bySlug.get(e.slug), here = page(); if (!x || here && here.slug === x.slug) return null;
  return { t: short(x), say: `I found this in the chapter ${short(x).replace(/ · /g, ", ")}, in ${x.track.title}`, go: { do: "goto", slug: x.slug, id: e.id } };
};

const nearest_ = (els) => { const box = detail.getBoundingClientRect(), mid = box.top + box.height / 2, d = (e) => { const r = e.getBoundingClientRect(); return Math.abs((r.top + r.bottom) / 2 - mid); }; return els.filter((e) => e.getBoundingClientRect().height).sort((a, b) => d(a) - d(b))[0]; };
const DO = {
  nothing: () => ({ t: "Okay" }),
  help: () => ({ t: "Here is what you can say", help: true, stay: true, ask: true }),
  micoff: () => ({ t: "Microphone off", off: true }),
  // The player
  part: ({ by }, on) => {
    P.home(true); const t = P.topic(by), ls = openLesson();
    if (t === "the start" && ls && ls.on() && ls.k > 0) return lessonTo(ls.k - 1, on);
    if (t) return { t: `${by > 0 ? "Next" : by < 0 ? "Back to" : "Again"}: ${t}` };
    if (P.state === "stop" && !by) return DO.read({}, on);
    if (P.state === "stop") return press(by < 0 ? ".dk-prev" : ".dk-next") ? { t: by > 0 ? "Next section" : by < 0 ? "Section before" : "Again" } : no("Press play first, then I can skip");
    const m = openLesson(); if (by > 0 && m && m.on() && m.k < m.n - 1) return lessonTo(m.k + 1, on);
    return no("This was the last topic here");
  },
  skip: ({ by, again }) => { if (P.state === "stop") return no("Nothing is playing yet. Say “play”"); P.skip(by); const s = Math.abs(by); return { t: again ? "Once more" : `${by < 0 ? "Back" : "Forward"} ${s >= 60 && s % 60 === 0 ? mins(s) : s + " seconds"}` }; },
  speed: ({ by, to }) => { const was = cfg.speed; P.setSpeed(to != null ? to : was + by, true); return { t: cfg.speed === was ? `Speed stays at ${was}×` : `Speed ${cfg.speed}×${cfg.speed === 1 ? ", normal" : ""}` }; },
  pause: () => { P.pause(); return { t: "Paused. Say “Hey, continue”", stay: true }; },
  // The place is kept: "start" goes on there
  stop: () => { roll(false); P.pause(); return { t: "Stopped. Say “Hey, start” to go on", stay: true }; },
  block: ({ by }, on) => {
    P.home(true); if (P.state === "stop") return by ? DO.part({ by }, on) : DO.read({}, on);
    const t = P.block(by); return t ? { t: `${by > 0 ? "Next" : by < 0 ? "Back to" : "Again"}: ${quote(t)}` } : no("This was the last part here");
  },
  read: () => { P.home(true); P.stop(); LabReader.open(); return { t: "Reading from here", stay: true }; },
  whole: async (c, on) => {
    const x = page(); if (!x) return no("Open a chapter first"); const m = openLesson(); if (m && m.on()) return lessonTo(0, true);
    P.home(true); P.stop(); detail.scrollTop = 0; await new Promise((r) => setTimeout(r, 150)); LabReader.open(); return { t: "From the beginning of the chapter", stay: true };
  },
  volume: ({ by }) => { const v = P.volume(); if (v == null) return no("Please use the volume keys of your computer"); if (by > 0 && v >= 1) return no("This is as loud as I can. Use the volume of your computer"); return { t: `Volume ${Math.round(P.volume(Math.max(Math.min(v, 0.1), v + by * 0.2)) * 100)}%` }; },
  auto: ({ on: want }) => { roll(want); return { t: want ? "The page moves slowly. Say “stop scrolling”" : "The page stands still" }; },
  play: async () => { if (P.state !== "play") { if (!detail.querySelector(".listen-btn") && $(".resume-here")) return visit($(".resume-here").getAttribute("href"), true, "Going on where you stopped"); if ($(".film:not([hidden])") || P.state === "pause") P.play(); else if (detail.querySelector(".listen-btn")) LabReader.open(); else return no("There is nothing to read aloud here"); } return { t: "Here we go", stay: true }; },
  // Lessons, chapters and other pages
  lesson: ({ k, by, last: end }, on) => {
    const m = openLesson(); if (!m) return no("This page has no lessons");
    const j = end ? m.n - 1 : k != null ? k - 1 : (m.on() ? m.k : m.at < 0 ? 0 : m.at) + by;
    if (j < 0) return no("This is the first lesson"); if (j >= m.n) return k != null ? no(`There are ${m.n} lessons here`) : no("This is the last lesson. Say “next chapter”");
    return lessonTo(j, on || by === 0);
  },
  chapter: ({ by, k }, on) => { if (!page()) return no("Open a track first, for example “open architecture patterns”"); const x = k ? page().track.topics.find((t) => t.md && new RegExp(`^Ch(?:apter)? ${k}\\b`).test(t.title)) || page().track.topics.filter((t) => t.md)[k - 1] : chapterBy(by); if (k && !x) return no(`There is no chapter ${k} here`); return x ? visit("#" + x.slug, on, `Opening ${short(x)}`) : no(by > 0 ? "This is the last chapter here" : "This is the first chapter here"); },
  finish: (c, on) => { const m = openLesson(); if (m && m.on()) { const k = m.k, end = k === m.n - 1; press(".st-next"); if (!end && on && P.state !== "play") LabReader.open(); return { t: end ? "Chapter finished. Well done!" : `Lesson ${k + 1} is done. Now: ${m.parts[m.k].name}`, stay: !end, cheer: true }; } const x = page(); if (!x) return no("There is no chapter open"); if (!isRead(x.slug)) setRead(x.slug, true); return { t: "Chapter marked as done. Well done!", cheer: true }; },
  page: ({ to, name: n }) => { location.hash = "#" + to; return { t: `Opening ${/^(home|start|my|practi)/.test(n) ? n : "the " + n}`, stay: true }; },
  back: () => {
    if ($(".film:not([hidden])") || !viewer.hidden) return DO.close({});
    leave(); history.back();
    // Back in the lesson that was left for a search: it goes on at the same sentence
    if (spot) setTimeout(async () => { const x = page(); if (!x || !spot || x.slug !== spot.slug) return; const go = spot.on; spot = null; if (!go || !await until(() => ready() && P.pane && P.pane.isConnected && P.items.length > 1)) return; await new Promise((r) => setTimeout(r, 300)); if (P.state === "pause") P.play(); else LabReader.open(); }, 300);
    return { t: "Back", stay: true };
  },
  open: async ({ q, or }, on) => {
    const p = prose(), x = page(), heads = p ? [...p.querySelectorAll("h2, h3")].map((h) => ({ t: name(h), h })) : [], m = openLesson();
    const part = m && bestOf(q, m.parts.map((y, k) => ({ t: y.name, k })), 0.95), here = bestOf(q, heads, part ? 1.21 : 0.75);
    if (here) { P.home(true); if (location.hash === `#${x.slug}/${here.h.id}`) here.h.scrollIntoView(); else location.hash = `#${x.slug}/${here.h.id}`; await new Promise((r) => setTimeout(r, 120)); if (on) readFrom(here.h); else { P.stop(); here.h.scrollIntoView(); } return { t: here.t, stay: true }; }
    if (part) return lessonTo(part.k, on);
    const list = all.filter((y) => y.md && !isCv(y)).map((y) => ({ t: short(y), y })), near = x && bestOf(q, list.filter((y) => y.y.track === x.track), 0.6), far = near || bestOf(q, list, 0.75);
    const tracks = TRACKS.filter((y) => y.topics.some((z) => z.md && !isCv(z))).map((y) => ({ t: y.title, y })), exact = !near && bestOf(q, tracks, 0.95);
    if (far && !exact && !(or && !near)) return visit("#" + far.y.slug, on, `Opening ${far.t}`);
    const tr = exact || bestOf(q, tracks, 0.6);
    if (tr) { const ns = tr.y.topics.filter((z) => z.md); return visit("#" + (ns.find((z) => !isRead(z.slug)) || ns[0]).slug, on, `Opening ${tr.t}`); }
    if (far) return visit("#" + far.y.slug, on, `Opening ${far.t}`);
    const b = q.length > 2 && bestOf(q, pressable(), 0.9); if (b) return pressIt(b);
    return or && !or.rest ? DO[or.do](or, on) : or ? DO.guess({ c: or }) : offer(q);
  },
  search: async ({ q }, on) => {
    if (!q) return { t: "What shall I search for?", ask: "search", stay: true };
    leave(); if (page()) spot = { slug: page().slug, on }; const old = detail.querySelector(".search-pane"); location.hash = `#search/${enc(q)}`;
    await until(() => { const s = detail.querySelector("#s-sum"); return s && detail.querySelector(".search-pane") !== old && !/Searching/.test(s.textContent); });
    const n = results().length; results().slice(0, 9).forEach((a, k) => a.setAttribute("data-say", k + 1));
    return n ? { t: `Found ${quote(q)}. Say “open the first one”`, ask: true, stay: true } : no(`Nothing found for ${quote(q)}`, { ask: true, stay: true });
  },
  result: async ({ k }, on) => {
    const a = results()[k - 1]; if (!results().length) { const m = openLesson(); return m && k <= m.n ? DO.lesson({ k }, on) : no("Search for something first"); }
    if (!a) return no(`There are only ${results().length} results`, { ask: true, stay: true });
    const t = name(a.querySelector(".r-h")), go = on || !!(spot && spot.on); a.click();
    if (go && await until(() => ready() && detail.querySelector(".listen-btn"))) { await new Promise((r) => setTimeout(r, 350)); const id = location.hash.split("/")[1], h = id && document.getElementById(id); if (h) readFrom(h); else LabReader.open(); }
    return { t: `Opening ${t}`, stay: true };
  },
  // Understanding
  // A name that was heard wrongly (ask-sound.js). m = { name, by, d }; to = what to do after "yes", which is remembered
  mean: ({ m, to }) => ({ ...no(`Do you mean ${spell(m.name)}? Say “yes” or “no”`, { ask: true, stay: true, offer: { ...to, meant: m, yes: true } }) }),
  // An answer out of the chapters (ask.js). Not quite sure: it says so
  tell: (c) => {
    const { hit, unsure } = c;
    const q = nameOf(hit.e), ask_ = q[0].toUpperCase() + q.slice(1), there = placeOf(hit.e);
    let text = tell(hit); if (!text && hit.part === "eg" && (hit.e.s || hit.e.more)) text = `The chapter has no example for that. ${hit.e.s ? "But in simpler words. " + hit.e.s : hit.e.more}`;
    if (!text) return no(hit.part === "eg" ? "The chapter has no example for that. Ask me something else" : "That's all the chapter says about it. Ask me something else", { chat: true });
    const first = unsure ? "I'm not sure, but this may help. " : heard(c);
    // It stands in another chapter: say where, and offer to go there
    if (there && hit.part === "a") return { t: `${ask_} · ${there.t}`, more: text, say: `${first}${there.say}. ${text} Shall I open it?`, ask: true, label: "Open it? Or ask me something else", offer: there.go };
    return { t: ask_, more: text, say: first + text, chat: true };
  },
  unknown: ({ q }) => no("I don't find that in the Learning Lab. Say “yes” to search for the words", { ask: true, offer: { do: "search", q: (q.toLowerCase().match(/[a-z0-9.#+-]+/g) || []).filter((w) => !/^(?:what|why|who|when|where|which|how|is|are|was|were|do|does|did|can|could|should|will|would|the|a|an|i|you|me|we|to|of|in|for|and|about|tell|explain|it|that|this)$/.test(w)).slice(-4).join(" ") || q }, stay: true }),
  what: async (c, on) => {
    const { q, also = [], near = [] } = c, m = near[0], sure = c.hit && c.hit.sure && says(c.hit.e, q), same = m && m.d < CLOSE && !(sure && m.d > 0.08), ask_ = m && { do: "mean", m, to: { do: "what", q: m.name } };
    if (same) return DO.what({ do: "what", q: m.name, meant: m }, on); if (ask_ && !sure && m.d < 0.24) return DO.mean(ask_);
    const list = Object.entries(await keywords()).flatMap(([k, text]) => k.split("|").map((t) => ({ t, text }))), qs = [q, ...also], flat = (x) => x.toLowerCase().replace(/[^a-z0-9]+/g, "").replace(/s$/, ""), named = await isName(q);
    // A name that this track doesn't explain ("error budget") is not the next best one here ("retry budget"): then another chapter answers
    const hit = named ? list.find((x) => flat(x.t) === flat(q)) : qs.map((x) => bestOf(x, list, 1)).find(Boolean) || !ask_ && qs.map((x) => nearest(x, list)).find(Boolean);
    if (ask_ && !sure) { const far = await elsewhere(c.said || `what is ${q}`); return far && far.sure ? DO.tell({ hit: far }, on) : DO.mean(ask_); }
    if (!hit) { const far = c.hit && c.hit.sure ? c.hit : await elsewhere(c.said || `what is ${q}`), best = far && far.sure ? far : c.hit || (far && far.maybe ? far : null); if (best) return DO.tell({ hit: best, unsure: !best.sure, meant: c.meant, yes: c.yes }, on); }
    if (!hit) return c && c.or ? DO.guess({ c: c.or }) : offer(q);
    tell({ e: { k: "k", h: "", q: [`what is ${hit.t}`], a: hit.text }, part: "a" });          // "why do we need it" belongs to this
    // One word of a longer name ("budget" -> "retry budget"): say which one is explained
    const first = heard(c) || (/^\S+$/.test(q.trim()) && /\s/.test(hit.t) && !flat(hit.t).endsWith(flat(q) + "s") && !named ? `I think you mean ${spell(hit.t)}. ` : ""); return { t: hit.t, more: hit.text, say: first + hit.text, role: "K", chat: true };
  },
  explain: ({ fig, code }, on) => {
    const p = detail.querySelector(".pane"); if (!p || !prose()) return no("Open a chapter first");
    if (code) { const el = nearest_([...p.querySelectorAll("pre.has-walk")]); return el ? { t: "The code", stay: P.aside(() => codeTalk(el), on) } : no("I found no code with an explanation here"); }
    if (fig) { const ts = talks(p), mid = innerHeight / 2, el = [...ts.keys()].filter((e) => ts.get(e).type === "fig" && e.getBoundingClientRect().height).sort((a, b) => { const d = (e) => { const r = e.getBoundingClientRect(); return Math.abs((r.top + r.bottom) / 2 - mid); }; return d(a) - d(b); })[0]; if (!el) return no("I found no picture here"); const b = ts.get(el); return { t: "The picture", stay: P.aside(() => oneOnly(p, el, "Let me explain this picture."), on) }; }
    const ex = explains(p), h = headNow((x) => ex.has(x)); if (!h) return no("There is no explanation for this part");
    const said = P.aside(() => oneOnly(p, h, "Let me explain this one."), on);
    return said ? { t: `In simple words: ${name(h)}`, stay: true } : { t: name(h), more: ex.get(h).split("\n")[0] };
  },
  // The moving picture (or the code that is explained) near the middle of the window
  scene: ({ by, on }) => {
    const w = document.querySelector(".cw.on"), all = window.LabStage ? LabStage.all() : [];
    if (by) { const s = all.find((x) => x.el === nearest_(all.filter((y) => !y.el.hidden).map((y) => y.el))); if (w && w.getBoundingClientRect().height) { const b = w.querySelector(`[data-c="${by}"]`); b.click(); return { t: by > 0 ? "Next step" : "One step back" }; } if (!s) return by > 0 ? DO.part({ do: "part", by: 1 }, on) : no("There is no moving picture here"); s.press(by > 0 ? "on" : "back"); return { t: s.steps[s.k].cap }; }
    const figs = [...detail.querySelectorAll(".figure")].filter((f) => f.stage), f = nearest_(figs), own = all.find((s) => !s.data.auto);
    if (f) { if (f.classList.contains("in3d") !== on) f.querySelector(".swap-btn").click(); f.scrollIntoView({ block: "center", behavior: "smooth" }); return { t: on ? "The moving picture" : "The flat drawing" }; }
    if (own) { if (own.el.classList.contains("off") === on) own.press("hide"); return { t: on ? "The moving picture" : "The moving picture is hidden" }; } return no("There is no moving picture here");
  },
  example: (c, on) => {
    const p = detail.querySelector(".pane"); if (!p || !prose()) return no("Open a chapter first");
    const ex = explains(p), eg = (h) => ex.has(h) && ex.get(h).split("\n").filter((l) => EG.test(l)), h = headNow((x) => (eg(x) || []).length); if (!h) return no("There is no example for this part");
    const ls = eg(h), last = +(h.dataset.eg || 0); h.dataset.eg = last + 1; const line = ls[last % ls.length];       // asked again: the next one
    return { t: `An example: ${name(h)}`, more: P.unasked() ? line : "", stay: P.aside(() => talk(h, line, { gap: 0.9, ...TOPIC }), on) };
  },
  recap: (c, on) => { const b = detail.querySelector(".recap-box"); if (!b) return no("This chapter has no recap"); P.home(true); const m = openLesson(); if (m && m.on() && !b.getBoundingClientRect().height) m.open(m.n - 1); LabReader.explain(b); return { t: "The chapter in short", stay: true }; },
  // Small conversations (talks.js), on pages with an answer book
  teach: async (c, on) => {
    const { q, also, e, near = [] } = c, m = near[0]; if (/^(?:about|a|the|something)$/.test(q || "")) return { t: "What shall I teach you? Say the topic", say: "What shall I teach you?", ask: "teach", stay: true };
    heard(c); if (m && m.d < 0.02) return DO.teach({ q: m.name }, on);
    const x = e ? { e, sure: true } : await entryFor(q, also); if (x && x.sure && (e || !m || m.d > 0.24 || says(x.e, q))) return { t: "Let's learn it", talk: Talks.teach(x.e) };
    // "teach me about casting": a name that sounds like it
    if (m && m.d < CLOSE) return DO.teach({ q: m.name }, on); if (m) return DO.mean({ m, to: { do: "teach", q: m.name } });
    const like = q && nearest(q, Object.keys(await keywords()).flatMap((k) => k.split("|").map((n) => ({ t: n })))), y = like && await entryFor(like.t); if (y && y.sure) return no(`Do you mean ${quote(like.t)}? Say “yes” or “no”`, { ask: true, stay: true, offer: { do: "teach", e: y.e } });
    if (x) return no(`Do you mean: “${nameOf(x.e)}?” Say “yes” or “no”`, { ask: true, stay: true, offer: { do: "teach", e: x.e } });
    return q ? no(`I find no chapter that teaches ${quote(q)}. Ask me something else`) : DO.explain({}, on);
  },
  interview: async () => { const l = await interviewItems(5); return l.length ? { t: "Interview", talk: Talks.interview(l) } : no("There is no interview here. Say “open interviews”, and choose one"); },
  review: () => { const x = again(); return x ? { t: "Let's see what you remember", talk: Talks.review(x, true) } : no("You haven't asked anything here yet. Ask me something first"); },
  missed: () => { const n = missed().length; return n ? { t: `Here ${n === 1 ? "is one question" : `are ${n} questions`} I couldn't answer`, missed: true, long: true } : { t: "There is no question I couldn't answer", long: true }; },
  // "Which chapter explains caching": the tables of the page say where each pattern is taught
  chap: async (c) => {
    const { q, also = [], near = [] } = c, m = near[0]; heard(c); if (m && m.d < 0.02) return DO.chap({ q: m.name });
    const p = prose(), rows = [...(p ? p.querySelectorAll("tbody tr") : [])].map((r) => ({ t: r.cells[0].textContent.trim(), a: [...r.querySelectorAll("a[href^='#']")].pop() })).filter((r) => r.a && bySlug.get(r.a.getAttribute("href").slice(1).split("/")[0]));
    const r = [q, ...also].map((x) => bestOf(x, rows, 0.8)).find(Boolean);
    if (!r && m && m.d < CLOSE) return DO.chap({ q: m.name });
    if (!r) { const hit = await anywhere(...[q, ...also].map((x) => `what is ${x}`)), there = hit && hit.maybe && placeOf(hit.e); if (m && !(hit && hit.sure)) return DO.mean({ m, to: { do: "chap", q: m.name } }); return there ? { t: `${nameOf(hit.e)} · ${there.t}. Shall I open it?`, say: `${there.say}. Shall I open it?`, ask: true, offer: there.go } : no(`I don't find a chapter about ${quote(q)}`); }
    const x = bySlug.get(r.a.getAttribute("href").slice(1).split("/")[0]); return { t: `${r.t}: ${x.title.replace(" · ", ", ")}. Shall I open it?`, say: `You find ${r.t} in ${x.title.replace(/^Ch(?:apter)? (\d+) · /, "chapter $1, ")}. Shall I open it?`, ask: true, offer: { do: "goto", slug: x.slug } };
  },
  goto: ({ slug, id }, on) => visit(`#${slug}${id ? "/h-" + id : ""}`, on, `Opening ${short(bySlug.get(slug))}`),
  quiz: (c, on) => {
    const m0 = headNow(() => true), l = pickQuiz("check", m0 ? name(m0) : "", 5); if (l.length) return { t: "Your turn", talk: Talks.quiz(l) };
    const p = detail.querySelector(".pane"), v = p && LabStudy.voice(p); if (!v) return no("Open a lesson first, then I can ask you");
    v.card.scrollIntoView({ block: "center" }); const said = P.aside(() => talk(v.card, v.ask || v.card.querySelector(".st-q").textContent, { gap: 0.4, role: "S" }), false);
    return { t: "Say your answer aloud. Then: “Hey, show the answer”", stay: said || true };
  },
  answer: () => {
    const card = detail.querySelector(".st-card"); if (!card || !openLesson() || !openLesson().on()) return no("There is no question here");
    if (!card.querySelector(".st-a") && !press('.st-card [data-st="show"]')) return no("This question is answered already");
    const a = card.querySelector(".st-a"); card.scrollIntoView({ block: "center" }); if (!a) return { t: "Good. Speaking keeps you awake.", stay: true };
    P.aside(() => talk(a, [...a.children].slice(1).map((e) => e.textContent.trim()).join("\n") || a.textContent, { gap: 0.4 }), false);
    return { t: "Did you know it? Say “I knew it” or “not yet”", stay: true };
  },
  knew: ({ yes }) => (press(`.st-card [data-st="${yes ? "yes" : "no"}"]`) ? { t: yes ? "Great, that's yours now" : "No problem, you will see it again", cheer: yes, stay: true } : no("Ask for the answer first")),
  where: () => { const x = page(), m = openLesson(), h = headNow(() => true); if (!x) return no("No chapter is open"); return { t: `${m && m.on() ? `Lesson ${m.k + 1} of ${m.n}` : short(x)}${h ? `, topic: ${name(h)}` : ""}`, long: true }; },
  left: () => { const m = openLesson(), on = m && m.on(), later = on ? m.parts.slice(m.k + 1).reduce((a, p) => a + p.listen, 0) : 0; if (P.state === "stop" && !m) return no("Nothing is playing"); return { t: `${mins(P.left())} left in this ${on ? "lesson" : "chapter"}${later ? `, then ${m.n - m.k - 1} lessons with ${later} minutes` : ""}`, long: true }; },
  // Notes and marks
  mark: () => { const x = page(), r = P.sentence(); if (!x || !r) return no("Play the lesson first, then I know which sentence"); const q = r.toString().trim(), h = headNow(() => true); addMark(x, prose(), "hl", q, h); return { t: `Highlighted: ${quote(q)}`, long: true }; },
  note: ({ text }) => { const x = page(); if (!x) return no("Open a chapter first"); if (!text) return { t: "What shall I write?", ask: "note", stay: true }; const h = headNow(() => true), r = P.sentence(), n = text[0].toUpperCase() + text.slice(1); addMark(x, prose(), "note", r ? r.toString().trim() : "", h, n); return { t: `Note saved: ${quote(n)}`, long: true }; },
  // Voices, helpers
  who: ({ who, on: want }) => { cfg[who] = want; save(); LabReader.sync(); return { t: `${{ talk: "Student", key: "Keywords", ex: "Explanations" }[who]} ${want ? "on" : "off"}` }; },
  // The explainer speaks English, Hinglish or both
  language: ({ l, on }) => {
    const p = prose(); if (l !== "en" && on !== false && !(p && p.hi)) return no("Hinglish is not on this page yet");
    if (l !== "en" && on !== false && !hindiReady(p)) return no("This device has no Hindi voice");
    if (on === undefined) { cfg.en = l !== "hi"; cfg.hi = l !== "en"; cfg.ex = true; save(); LabReader.sync(); } else P.language(l, on);
    const both = cfg.en !== false && cfg.hi, name = both ? "English and Hinglish" : cfg.hi ? "Hinglish" : "English"; return { t: `Explanations in ${name}`, say: `Okay. I explain in ${name}.` };
  },
  voice: ({ sort }) => { const l = NATURAL.filter(([v]) => !sort || v[1] === sort), k = l.findIndex(([v]) => v === cfg.voice), v = l[(k + 1) % l.length]; P.pick(v[0]); return { t: `Voice: ${v[1].split(" ·")[0]}` }; },
  voices: () => { P.showMore(true); return { t: "Here are the voices", stay: true }; },
  // Film, pictures, page
  film: () => { P.home(true); return press(".film-btn") ? { t: "Film starts", stay: true } : no("This chapter has no film"); },
  picture: () => {
    const m = innerHeight / 2, fs = [...detail.querySelectorAll(".figure")].filter((f) => f.getBoundingClientRect().height), d = (f) => { const r = f.getBoundingClientRect(); return Math.abs((r.top + r.bottom) / 2 - m); }, f = fs.sort((a, b) => d(a) - d(b))[0];
    if (!f) return no("I found no picture here"); f.querySelector(".zoom-btn").click(); return { t: "Say “zoom in”, “zoom out” or “close”", ask: true };
  },
  zoom: ({ by }) => (viewer.hidden ? DO.picture() : (press(`#viewer [data-z="${by > 0 ? "in" : "out"}"]`), { t: by > 0 ? "Bigger" : "Smaller", ask: true })),
  close: ({ menu }) => {
    if (!viewer.hidden) press("#viewer [data-z=close]"); else if ($(".film:not([hidden])")) press('.film [data-f="close"]'); else if ($("dialog[open]")) $("dialog[open]").close(); else if (menu || $(".side-open")) showMenu(false); else P.showCast(false);
    return { t: "Closed" };
  },
  scroll: ({ by, to }) => { away(12000); const el = viewer.hidden ? detail : viewer.querySelector(".viewer-stage"); el.scrollTo({ top: to != null ? to * el.scrollHeight : el.scrollTop + by * el.clientHeight * 0.8, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); return { t: to === 0 ? "Top of the page" : to === 1 ? "End of the page" : by > 0 ? "Down" : "Up" }; },
  theme: ({ dark }) => { const now = document.documentElement.dataset.theme !== "light"; if (dark == null || dark !== now) press(".theme-btn"); return { t: (dark == null ? !now : dark) ? "Dark colours" : "Light colours" }; },
  tree: () => { if (!menuShown()) showMenu(true); const b = $(".side-top button:not(.to-page)"); if (b && !b.closest("[hidden]")) b.click(); return { t: "All topics are in the menu. Say “open” and a name", stay: false }; },
  numbers: ({ on: want }) => { if (!want) { noNumbers(); return { t: "Numbers are off" }; } const n = putNumbers(); return n ? { t: `Say a number from 1 to ${n}`, ask: true } : no("I found nothing to press here"); },
  press: ({ k, q, sure }) => {
    if (k) { if (!marked.length) return results().length ? DO.result({ k }) : no("Say “show numbers” first"); return marked[k - 1] && marked[k - 1].e.isConnected ? pressIt(marked[k - 1], sure) : no(`Say a number from 1 to ${marked.length}`, { ask: true }); }
    const b = bestOf(q, pressable(), 0.6); return b ? pressIt(b, sure) : no(`I see no button ${quote(q)}. Say “show numbers”`);
  },
  // The last one again, a bit more or less: speed, page, volume, picture
  more: ({ back }, on) => { if (!last || !/^(speed|scroll|volume|zoom)$/.test(last.do) || last.by == null) return no("More of what? Say it in one sentence, for example “a little slower”"); const c = { ...last, by: back ? -last.by : last.by }; return DO[c.do](c, on); },
  guess: ({ c }) => no(`Did you mean: ${SAY[c.do] ? SAY[c.do](c) : c.do}? Say “yes” or “no”`, { ask: true, offer: c, stay: true }),
  undo: async () => {
    const o = old; if (!o) return no("There is nothing to undo"); old = null; roll(false); noNumbers();
    if (cfg.speed !== o.speed) P.setSpeed(o.speed, true); if (cfg.vol !== o.vol) P.volume(o.vol ?? 1); if (cfg.voice !== o.voice) P.pick(o.voice);
    if (document.documentElement.dataset.theme !== o.theme) press(".theme-btn"); if (menuShown() !== o.menu) showMenu(o.menu); if (document.body.classList.contains("focus") !== o.focus) press(".st-focus, [data-r=focus]");
    if (!viewer.hidden) press("#viewer [data-z=close]");
    if (location.hash !== o.hash) { leave(); history.back(); await new Promise((r) => setTimeout(r, 400)); return { t: "Back to where you were", stay: true }; }
    const m = openLesson();
    if (m && m.on() && o.lesson != null && m.k !== o.lesson) { m.open(o.lesson); if (o.state !== "stop") { LabReader.open(); await new Promise((r) => setTimeout(r, 500)); if (o.say) P.goTo(o.say, o.i); return { t: "Undone", stay: true }; } }
    P.home(true); if (!(o.say && !o.solo && P.goTo(o.say, o.i))) detail.scrollTop = o.top; return { t: "Undone" };
  },
  menu: ({ on }) => { if (menuShown() !== on) showMenu(on); return { t: on ? "Menu is open" : "Menu is hidden" }; },
  focus: ({ on }) => { if (document.body.classList.contains("focus") !== on && !press(".st-focus, [data-r=focus]")) return no("Open a lesson first"); return { t: on ? "Only the lesson" : "Everything is back" }; },
  sleepy: () => { LabStudy.sleepy(); return { t: "Let's do something active", stay: true }; },
  awake: ({ on }) => { if (!shared.awakeHere || !shared.awakeHere()) return no("Open a chapter first"); shared.toggleAwake(on); return { t: on ? "I keep you awake: a question after a topic" : "No more questions in between", say: on ? "Okay. Every two or three minutes I ask you a short question." : "Okay, no more questions." }; },
  rest: () => { rest(true); return { t: "Enjoy your break", stay: true }; },
};
// What the page asks when it isn't sure
const SAY = { language: (c) => `explain in ${{ en: "English", hi: "Hinglish", both: "both languages" }[c.l]}`, scene: (c) => (c.by ? (c.by > 0 ? "next step" : "previous step") : c.on ? "show the moving picture" : "show the flat drawing"), part: (c) => (c.by > 0 ? "skip this topic" : c.by < 0 ? "previous topic" : "repeat this section"), block: (c) => (c.by > 0 ? "skip this paragraph" : c.by < 0 ? "previous paragraph" : "repeat this"), lesson: (c) => (c.by > 0 ? "next lesson" : c.by < 0 ? "previous lesson" : "start this lesson again"), chapter: (c) => (c.by > 0 ? "next chapter" : "previous chapter"), whole: () => "start this chapter again", speed: (c) => (c.to ? "normal speed" : c.by > 0 ? "faster" : "slower"), volume: (c) => (c.by > 0 ? "louder" : "softer"), scroll: (c) => (c.to === 0 ? "go to the top" : c.to === 1 ? "go to the end" : c.by > 0 ? "scroll down" : "scroll up"), skip: (c) => (c.by > 0 ? "go forward" : "go back a little"), play: () => "start playing", page: () => "go to the main menu", tree: () => "show all topics", menu: (c) => (c.on ? "show the menu" : "hide the menu"), who: (c) => `${{ talk: "student", key: "keywords", ex: "explanations" }[c.who]} ${c.on ? "on" : "off"}`, theme: (c) => (c.dark ? "dark mode" : "light mode"), auto: (c) => (c.on ? "keep scrolling" : "stop scrolling"), numbers: () => "show numbers", mark: () => "highlight this", finish: () => "mark this lesson as done", example: () => "give me an example", explain: () => "explain this", recap: () => "the summary", quiz: () => "ask me a question", left: () => "how much time is left", where: () => "where am I", micoff: () => "microphone off", read: () => "read from here", voice: () => "change the voice", picture: () => "enlarge the picture", film: () => "play the film", rest: () => "take a break", focus: () => "focus view" };
const KEEP = /^(undo|where|left|help|guess|nothing|more|numbers|micoff)$/;
const one = async (c, on) => {
  if (!KEEP.test(c.do)) { old = now(); last = c; }
  if (marked.length && !/^(press|result|numbers|scroll|auto)$/.test(c.do)) noNumbers();
  if (rolling && /^(stop|pause)$/.test(c.do)) { roll(false); if (!on) return { t: "The page stands still" }; }
  return DO[c.do](c.do === "result" && marked.length ? { do: "press", k: c.k } : c, on);
};
const MOVE = /^(open|lesson|chapter|part|block|result|page)$/;
// These show what is read now. A part that is folded away opens first
const SEE = /^(open|lesson|part|block|skip|whole|read|play|recap|explain|example|finish|undo)$/;
let shown = 0;
const showIt = async () => {
  const my = ++shown; for (const ms of [250, 900]) {
    await new Promise((r) => setTimeout(r, ms)); const it = P.items[P.i]; if (my !== shown || P.state === "stop" || !it || !it.el || !it.el.isConnected || Date.now() < (shared.look || 0)) return;
    if (!it.el.getBoundingClientRect().height && P.pane && P.pane.toPart) P.pane.toPart(it.el);
    reveal(it.el);
  }
};
export const act = async (c, on) => {
  try {
    if (c.do === "result" && marked.length) c = { ...c, do: "press" };
    const list = [c, ...(c.then || [])]; let r = null, go = on; shown++;
    if (!/^(scroll|auto|more|where|left|help)$/.test(c.do)) { shared.look = shared.hold = 0; shared.moved = null; }
    for (let k = 0; k < list.length; k++) {
      // "go to the pattern map and start playing": it starts at the new place
      if (list[k + 1] && list[k + 1].do === "play" && MOVE.test(list[k].do)) { go = true; list.splice(k + 1, 1); }
      const stay = r && r.stay; r = await one(list[k], go); if (r.bad) return r; if (stay) r.stay = true;
      if (list[k + 1]) await new Promise((ok) => setTimeout(ok, 500));
    }
    if (go && !on && !r.stay && P.state === "pause") { P.play(); r.stay = true; }
    if (SEE.test(list[list.length - 1].do)) showIt();
    return r;
  } catch (e) { console.error(e); return no("That didn't work. Please try again"); }
};
