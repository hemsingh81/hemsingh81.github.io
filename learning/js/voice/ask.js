/* "Hey, why did the checkout crash?": answers questions in natural words, about the chapter that is open and about every other one,
   and remembers what you talk about. Nothing is invented: the answers are the text of the chapters (ask-make.js makes a book of answers out of
   each one), and for some chapters answers that were written by hand (explain/ask/<chapter>.json). ask-find.js looks for the same words and
   learning/meaning.bin for sections with the same meaning, then a small open model reads the best ones (ask-worker.js). Until that is loaded, or without a connection, the words alone decide */
import { V, store } from "lab/core";
import { makeBook, words, bare, heart, tidy, same, lost, namesIn, pointsBack, pieces, told, hits } from "lab/ask-find";
import { make, sentences } from "lab/ask-make";
import { makeSounds } from "lab/ask-sound";

const HAND = new Set(["arch-story"]);                 // chapters with answers written by hand
let worker = null, ready = false, asleep = 0, n = 0; const waits = new Map();
export const status = { p: 0, ready: false, error: "" };
const get = (f, kind = "json") => fetch(`${f}?v=${V}`).then((r) => (r.ok ? r[kind]() : null)).catch(() => null);
const once = {}, json = (f) => once[f] || (once[f] = get(f));

/* ---------- The model and the site list, beside the page ---------- */
const drop = () => { if (worker) worker.terminate(); worker = null; ready = status.ready = false; waits.forEach((ok) => ok(null)); waits.clear(); };
export const wake = () => {
  clearTimeout(asleep); mine = false; if (worker) return;
  try {
    worker = new Worker(`js/voice/ask-worker.js?v=${V}`, { type: "module" });
    worker.onmessage = ({ data: d }) => { if (d.p) status.p = d.p; else if (d.ready) ready = status.ready = true; else { if (d.error) status.error = d.error; const ok = waits.get(d.id); waits.delete(d.id); if (ok) ok(d.out || null); } };
    worker.onerror = (e) => { status.error = e.message || "no worker"; drop(); };
    if (!(navigator.connection && navigator.connection.saveData)) worker.postMessage({ start: true });          // else the words alone must do
  } catch (e) { status.error = String(e); worker = null; }
};
// The microphone is off: the model leaves the memory after a while
export const sleep = () => { clearTimeout(asleep); asleep = setTimeout(drop, 90e3); };
const send = (m, ms) => (!worker ? Promise.resolve(null) : new Promise((ok) => { const id = ++n; waits.set(id, ok); worker.postMessage({ id, ...m }); setTimeout(() => { if (waits.delete(id)) ok(null); }, ms); }));
// The text search (js/app/search.js) uses the same models: rows of search-index.json, by the words at once, by meaning when the models are here
let mine = false; export const rowsFor = async (q, how) => { if (!worker) { wake(); mine = true; } else clearTimeout(asleep); const out = await send({ q, rows: how }, how === "words" ? 15e3 : 120e3); if (mine) sleep(); return out; };
const read = (a, b) => (ready && a.length ? send({ a, b }, 5000) : Promise.resolve(null));

// The sections with the nearest meaning, of one page or everywhere: [[slug, id, row]]. null: not loaded yet, then the words must do
const nearTo = (q, page) => (ready && q ? send({ q, page }, 3000) : Promise.resolve(null));
const fnv = (t) => { let h = 0x811c9dc5; for (const c of new TextEncoder().encode(t)) h = Math.imul(h ^ c, 0x01000193) >>> 0; return h; };          // the same in tools/build-meaning.py
// The best answers of a book by the words (list, already ranked), and after them those of the sections with the nearest meaning
const withNear = (list, ranked, ids, each = 2) => {
  const out = [...list], has = new Set(list.map((x) => x.e)); ids.forEach((id) => ranked.filter((x) => { if (!x.e.id) return false; x.e.no = x.e.no || fnv(x.e.id); return x.e.no === id; }).sort((a, b) => (b.e.k === "h") - (a.e.k === "h") || b.s - a.s).slice(0, each).forEach((x) => { if (!has.has(x.e)) { has.add(x.e); out.push(x); } })); return out;
};

/* ---------- The books ---------- */
const books = new Map();                              // chapter -> its book, the last ones that were needed
export const nameOf = (e) => e.q[0] || e.h;
const bookFor = (slug) => {
  if (books.has(slug)) { const b = books.get(slug); books.delete(slug); books.set(slug, b); return b; }
  const b = (async () => {
    const [md, why, all, own, hand, quiz] = await Promise.all([get(`notes/${slug}.md`, "text"), json(`explain/${slug}.json`), json("explain/keywords/common.json"), json(`explain/keywords/${slug.split("-")[0]}.json`), HAND.has(slug) ? json(`explain/ask/${slug}.json`) : null, HAND.has(slug) ? json(`explain/ask/quiz/${slug}.json`) : null]);
    if (!md) { books.delete(slug); return null; }
    const made = make(md, why || {}, { ...all, ...own }), heads = new Map(made.filter((e) => e.k === "h").map((e) => [e.id, e]));
    // What helps when you ask on: the next piece of the same part, its explanation in simple words, its example
    made.forEach((e, k) => { const h = heads.get(e.id), next = made[k + 1]; if (next && e.id && next.id === e.id && next.k === "p") e.next = next; if (h && h !== e) { e.s = h.a; e.eg = h.eg; } });
    (hand || []).forEach((e) => { e.hand = 1; }); const list = [...(hand || []), ...made]; list.forEach((e) => { e.slug = slug; });
    return { slug, quiz: quiz || [], ...makeBook(list) };
  })();
  books.set(slug, b); if (books.size > 14) books.delete(books.keys().next().value); return b;
};
let book = null, small = null, slug = "";
// page: the chapter that is open, "" where there is none
export const loadBook = async (page) => {
  if (!small) small = json("explain/ask/common.json").then((l) => l || []);
  if (slug === page) return; slug = page; book = null; const b = page ? await bookFor(page) : null; if (slug === page) book = b;
};
const open = async () => (slug && !book ? (book = await bookFor(slug)) : book);

/* ---------- Finding ---------- */
// What we talk about: a question that points back ("why is that") belongs to it
let topic = null; const FRESH = 4 * 60e3;
const fresh = () => topic && Date.now() - topic.t < FRESH ? topic : null;
// name: what you asked about, in your words ("who is Suresh" -> "Suresh"): the next question may only say "he"
let asked = ""; const thing = (s) => s.replace(/^(?:(?:what|who|how|why|where|when|which|is|are|was|were|does|do|did|can|should) )+(?:(?:an?|the|i|you|we) )?/i, "").split(/\s+/).slice(0, 7).join(" ");
const about = (e, part) => { topic = { e, part: e[part] ? part : "a", t: Date.now(), name: asked || thing(nameOf(e)) }; };
// How sure: 0 to 1. The model says about -11 to 10; 0 and more was nearly always a good answer (176 questions of another writer)
const SURE = [0.5, 0.42], MAYBE = [0.28, 0.3], scale = (x) => Math.max(0, Math.min(1, 0.5 + x / 20));
const SIMPLE = /\b(?:simpl\w*|eas(?:y|ier|ily)|(?:didn't|did not|don't|do not|not|can't) (?:understand|get|got|follow)|layman|in short|shorter|again)\b/i, EG = /\bexamples?\b|\bfor instance\b/i, MORE = /\b(?:more|else|detail|deeper|further|continue)\b|^(?:and |but )?why(?: is (?:that|it|this)(?: so)?| so| that)?$|^(?:and then|and|so what|what then|go on|really)$/i;
// What is left without the small words: the thing somebody asks about
const names = (s) => s.toLowerCase().replace(/\b(?:can|could|you|please|give|me|tell|show|say|explain|its?|this|that|of|for|an?|the|one|some|any|in|with|more|simply|simple|simpler|words?|way|language|easier|easy|easily|make|again|example|examples|another|daily|life|real|everyday|about|i|is|so|why|and|but|then|what|else|didn't|did|not|don't|do|understand|get|short|shorter|detail|details|on|go|to|know|want|bit|little|much|a|topic|lesson|section|part|paragraph|line|sentence|picture|diagram|table|whole|chapter|page|now|here|just|got|get|point|idea|bro|sir|yaar|completely|properly|clearly)\b/g, "").trim();
// A follow-up to the last answer: { e, part } or null
export const follow = (said) => {
  const t = fresh(), s = bare(said); if (!t || s.split(/\s+/).length > 9) return null; const e = t.e;
  const plain = pointsBack(s) || s.split(/\s+/).length < 8, left = names(s);
  if (!plain || left) return null;                     // it names something new: a question of its own
  if (EG.test(s)) return { e, part: "eg" };
  if (SIMPLE.test(s)) return { e, part: "s" };
  if (MORE.test(s)) return e.next && (!e.more || t.part === "more") ? { e: e.next, part: "a" } : e.more && t.part !== "more" ? { e, part: "more" } : null;
  return null;
};
// "who are you", "how are you doing": nearly the same words as one of the written questions
const strange = (s, q) => { const b = new Set(tokens(q)); return words(s).some((w) => ![...b].some((y) => y.startsWith(w.slice(0, 4)))); };
const tokens = (x) => x.toLowerCase().replace(/['’]/g, "").match(/[a-z0-9]+/g) || [];
const smallTalk = (s, list) => { const a = tokens(s); return list.find((e) => e.q.some((q) => { const b = tokens(q); return 2 * a.filter((w) => b.includes(w)).length / (a.length + b.length) >= (strange(s, q) ? 0.85 : 0.8); })); };
const HANDY = 0.15;                                    // an answer written for the question is better than a piece of the text
// One answer may stand for several ways to ask: the one with the most words in common is read with it
const wording = (e, s) => { if (!e.also) return `${nameOf(e)}.`; const w = new Set(words(s)); return e.q.map((q) => { const l = new Set(words(q)); return [q, [...l].filter((x) => w.has(x)).length / (l.size + w.size || 1)]; }).sort((a, b) => b[1] - a[1])[0][0]; };
const line = (e, s) => { const w = wording(e, s), n = nameOf(e); return `${w === n || w === `${n}.` ? w : `${n} ${w}`} ${e.a}`; };
// "why do we need it" -> "dead-letter queue, why do we need it"
const withTopic = (s) => { const t = fresh(); return t && !t.e.c && pointsBack(s) ? `${t.name}, ${s}` : s; };
// The best of some answers for a question: [{ e, s }], the best first
// Word for word the same question comes before one that is only nearly the same
const sameWords = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const judge = async (s, list) => { const names = namesIn(s), fit = await read(list.map(() => s), list.map((x) => line(x.e, s))); return (fit ? list.map((x, k) => ({ e: x.e, s: x.e.k === "q" && x.e.q.some((q) => same(s, q) || sameWords(q) === sameWords(s)) ? Math.max(x.e.q.some((q) => sameWords(q) === sameWords(s)) ? 0.99 : 0.95, scale(fit[k])) : scale(fit[k]) + (x.e.hand ? HANDY : 0) - lost(s, names, x.e) })) : list).sort((a, b) => b.s - a.s); };
const level = (hit) => { const k = ready ? 0 : 1; return { ...hit, sure: hit.s >= SURE[k], maybe: hit.s >= MAYBE[k] }; };
// The best answer of this chapter, how sure it is (s), and the second best (other). all = the sentence and other ways it may have been heard
export const find = async (...all) => {
  const s = bare(all[0]), t = fresh(), back = t && !t.e.c && pointsBack(s), who = /\b(?:he|she|him|her|his|it|its|they|them)\b/i.test(s);
  // Small talk ("who are you") is known by its words
  const chat = !back && small && smallTalk(s, (await small)); if (chat) return { e: chat, part: "a", s: 1, sure: true, maybe: true };
  const b = back && t.e.slug && t.e.slug !== slug ? await bookFor(t.e.slug) : await open(); if (!b) return null;
  const ways = !back ? [[s, 0]] : words(s).length > 2 && !who ? [[s, 0], [withTopic(s), 0]] : [[withTopic(s), 0]];
  if (!back) for (const [k, x] of all.entries()) { if (k) ways.push([bare(x), 0.05]); const m = b.mend(bare(x)); if (m) ways.push([m, 0.06]); }
  let r = []; const tried = new Set(), at = b.list[0] && b.list[0].slug, close = ways[0] && words(ways[0][0]).length > 1 ? await nearTo(ways[0][0], at) : null;
  for (const [x, less] of ways.slice(0, 5)) { if (!x || tried.has(x)) continue; tried.add(x); const all = b.rank(x), l = all.slice(0, tried.size > 1 ? 8 : 16); (await judge(x, tried.size === 1 && close ? withNear(l, all, close.map((y) => y[1])) : l)).slice(0, 3).forEach((y) => r.push({ e: y.e, s: y.s - less })); if (!back && r[0].s > 0.8) break; }
  if (!r.length) return null; r.sort((x, y) => y.s - x.s); r = r.filter((x, k) => r.findIndex((y) => y.e === x.e) === k);
  if (back) r = r.filter((x) => x.e.a !== t.e.a); if (!r.length) return null;          // the same answer twice helps nobody
  const [best, next] = r; if (back && t.e.hand && t.e.more && t.part === "a" && best.s < 0.7) return level({ e: t.e, part: "more", s: 0.6 });
  const part = EG.test(s) && best.e.eg ? "eg" : SIMPLE.test(s) && best.e.s ? "s" : "a";
  return level({ e: best.e, part, s: Math.min(1, best.s), other: next && next.s > best.s - 0.15 ? { e: next.e, part: "a" } : null });
};
// The same in all other chapters: the site list names some, their books are read
export const elsewhere = async (said, fits = () => true, most = 6) => {
  // The whole text first: the situation belongs to the question. Only when it finds nothing good, the question at its end alone
  said = tidy(said); const hit = await seek(said, fits, most), core = heart(said); if (hit && hit.s >= 0.6 || core === said) return hit;
  const alone = await seek(core, fits, most); return !hit || alone && alone.s > hit.s + 0.1 && (words(core).length > 1 || hit.s < 0.4) ? alone : hit;
};
// "What would you do?" has no word to look for: these pages know what is asked with it
const HALF = ["why-half", "why-short"];
const seek = async (said, fits, most) => {
  wake(); const s = withTopic(bare(said)), old = s !== bare(said) ? fresh().e.a : "", ws = [...new Set(words(s))], half = ws.length < 3 ? HALF : [];
  const [found, close] = !ws.length ? [half] : await Promise.all([send({ ws, most: most + 1, url: new URL(`explain/ask/site.txt?v=${V}`, location.href.split("#")[0]).href }, 15000), nearTo(s)]); if (!found && !close) return null;
  // Chapters by the words, and those of the 8 best sections by meaning
  const ids = new Map(); (close || []).forEach(([p, id]) => { if (p !== slug && (ids.has(p) || ids.size < 6)) ids.set(p, [...(ids.get(p) || []), id]); });
  const near = [...(found || []).filter((x) => x !== slug).slice(0, ids.size ? 4 : most), ...ids.keys()];
  const l = (await Promise.all([...new Set([...near, ...half])].map(bookFor))).filter(Boolean).flatMap((b) => { const ok = (x) => x.e.a !== old && fits(x.e) && (ws.length || x.s === 1), all = b.rank(s); return withNear(all.slice(0, 9).filter(ok).slice(0, ids.size ? 2 : 4), all.filter(ok), ids.get(b.slug) || []); }); if (!l.length) return null;
  // Two answers that fit about the same: the one from the better section. The same question, word for word, always wins
  const place = (e) => { const k = (close || []).findIndex(([p, id]) => p === e.slug && id === e.no); return k < 0 ? 0 : 0.08 * (1 - k / 8); };
  const [best, next] = (await judge(s, l)).map((x) => ({ ...x, o: x.s >= 0.95 ? x.s + 1 : x.s + place(x.e) })).sort((x, y) => y.o - x.o); const hit = level({ e: best.e, part: "a", s: best.s, far: true, other: next && next.s > best.s - 0.15 ? { e: next.e, part: "a", far: true } : null }); return { ...hit, maybe: hit.s >= 0.43 };
};
// Heard in more than one way: the first one that gives a sure answer
export const anywhere = async (...all) => { let top = null; for (const x of [...new Set(all.map((y) => y.toLowerCase()))].slice(0, 3)) { const hit = await elsewhere(x); if (hit && (!top || hit.s > top.s)) top = hit; if (top && top.sure) break; } return top; };
// A technical name that was heard wrongly ("our back" -> RBAC), found by its sound. What you said yes to once is remembered
let namesP = null; const byName = () => (namesP = namesP || fetch(`explain/ask/names.txt?v=${V}`).then(async (r) => (r.ok ? makeSounds(await r.text()) : null)).catch(() => (namesP = null)));
// Heard like this from a real learner, and too far away to be found by the sound
const HEARD = { "voltage ground injection": "prompt injection", malapar: "MelaPass" };
const low = (x) => x.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
export const CLOSE = 0.12;
// sentence: a whole sentence, where ordinary words are more likely than after "what is ..."
export const meant = async (said, sentence = false) => {
  const S = await byName(); if (!S || !said[0]) return []; const mine = { ...HEARD, ...store.get("lab-heard", {}) }, t = ` ${low(said[0])} `, old = Object.keys(mine).filter((k) => t.includes(` ${k} `)).sort((a, b) => b.length - a.length)[0];
  return [...(old ? [{ name: mine[old], by: old, d: -1, rest: 0, text: t.replace(` ${old} `, ` ${mine[old]} `).trim() }] : []), ...S.fix(said, sentence ? 0.2 : 0.06)].map((x) => (sentence ? x : { ...x, first: said[0] }));
};
// Do these words really stand in the answer?
export const says = (e, q) => ` ${low(`${nameOf(e)} ${e.a}`)}`.includes(` ${low(q)}`);
export const isName = async (q) => { const S = await byName(); return !!S && S.known(q); };
export const learn = ({ by, first, name }) => { const mine = store.get("lab-heard", {}); for (const x of [first, by]) if (x) { delete mine[low(x)]; mine[low(x)] = name; } store.set("lab-heard", Object.fromEntries(Object.entries(mine).slice(-99))); };
// The question again with the names that sound alike: the first one that a chapter answers for sure
const again_ = async (l) => { for (const m of l.slice(0, 3)) for (const x of m.rest ? [m.text, `what is ${m.name}`] : [m.text]) { let hit = await find(x); if (!(hit && hit.sure && !hit.e.c)) hit = await elsewhere(x); if (hit && hit.sure && !hit.e.c) return { m, hit }; } return null; };
// The words of an answer; they are what we talk about from now on
export const tell = (hit) => { about(hit.e, hit.part); if (!hit.e.c) remember(nameOf(hit.e), null, hit.e.slug); topic.other = hit.other || null; return hit.e[hit.part] || ""; };

// A sentence for the page (c = the command that was understood, or null): is it a question? Gives the command to do
const ASKS = /^(?:what|why|who|whom|whose|when|where|which|how|is|are|was|were|do|does|did|can|could|should|will|would|has|have|had|am|describe|explain|difference|define|and|but|teach|give|tell)\b/i, GO = /\b(?:show|take|bring|go)(?: me)?(?: to)? (?:it|that|this|there|the place|that place|that part)(?: (?:on|in) the (?:page|chapter|screen))?$|\bwhere (?:is|does) (?:it|that|this) (?:stand|written|come|on the page|in the chapter)\b/i;
export const route = async (said, c, others = []) => {
  if (c && /^(?:teach|chap)$/.test(c.do) && c.q) return { ...c, near: await isName(c.q) ? [] : await meant([c.q, ...(c.also || [])]) };
  if (c && /^(?:teach|interview|review|missed|chap)$/.test(c.do)) return c;
  const s = bare(said), t = fresh(), soft = !c || c.do === "guess" || c.own || c.or, many = s.split(/\s+/).length;
  // Just now you heard an answer: "explain it", "an example" belong to it, not to the lesson
  const now = t && Date.now() - t.t < (t.e[t.part] || "").length * 70 + 25e3;
  // "no, the other one": the second best answer
  if (now && t.other && /^(?:no|nope|not that|wrong|that's wrong|i didn't (?:mean|ask) that|(?:no )?(?:not that )?(?:tell me )?the other(?: one)?|other one|something else)$/i.test(s.replace(/[,.]/g, ""))) return { do: "tell", hit: t.other };
  if (now && !t.e.c && GO.test(s) && t.e.h) return t.e.slug && t.e.slug !== slug ? { do: "goto", slug: t.e.slug, id: t.e.id } : { do: "open", q: t.e.h, heard: s };
  if (t && !t.e.c && (soft || now && /^(?:explain|example|what|search)$/.test(c.do) && !c.fig)) { const f = follow(said); if (f) return { do: "tell", hit: f }; }
  const asks = ASKS.test(s) && many > 2 || !c && many < 8 && !!(await byName().then((S) => S && S.inside(s)));          // or only a name: "SQL injection"
  if (!(soft || c.do === "what" || c.do === "search" && asks || many > 3 && asks)) return c;
  if (!pointsBack(s) || !t) asked = thing(s);
  const hit = await find(said, ...others);
  // A command that was understood wins, unless the sentence is clearly a question that stands in the book. Small talk never wins against a command
  const cmd = c && c.do !== "guess" ? c.do : "", clear = !cmd ? 0 : /^(?:what|search)$/.test(cmd) ? 0.17 : /^(?:explain|example)$/.test(cmd) && !c.fig && names(s) ? 0.05 : many > 7 && /^(?:where|left)$/.test(cmd) ? 0.12 : asks && many > 5 ? 0.2 : cmd === "explain" ? 0.35 : 0.5;
  const near = cmd === "what" && !await isName(c.q) ? await meant([c.q, ...(c.also || [])]) : [];
  if (hit && !(near.length && near[0].d < 0.24 && !says(hit.e, c.q)) && hit.s >= SURE[ready ? 0 : 1] + clear && !(clear && hit.e.c)) return { do: "tell", hit };
  if (cmd === "what") return { ...c, hit: hit && hit.maybe && !hit.e.c ? hit : null, said, near };       // no keyword with this name: then this answer
  const like = asks || !cmd && many > 2 ? await meant([s, ...others], true) : [], other = like.length && like[0].d < CLOSE ? await again_(like.filter((m) => m.d < CLOSE)) : null;
  if (other) return { do: "tell", hit: other.hit, meant: other.m };
  if (cmd) { const x = asks && like.length ? await again_(like) : null; return x ? { do: "mean", m: x.m, to: { do: "tell", hit: x.hit } } : c; }
  if (!asks && !(hit && hit.maybe)) { const x = like.length ? await again_(like) : null; return x ? { do: "mean", m: x.m, to: { do: "tell", hit: x.hit } } : c; }
  // Not in this chapter, or not sure: what do the others say?
  const far = asks ? await anywhere(said, ...others) : null, best = far && far.sure && !(hit && hit.s >= far.s - 0.15) ? far : hit && hit.maybe && !hit.e.c ? hit : far && far.maybe ? far : null;
  if (best && best.sure) return { do: "tell", hit: best };
  const x = like.length ? await again_(like) : null; if (x) return { do: "mean", m: x.m, to: { do: "tell", hit: x.hit } };
  if (asks && t && !t.e.c && pointsBack(s) && (t.e.more || t.e.next)) return { do: "tell", hit: t.e.more && t.part !== "more" ? { e: t.e, part: "more" } : t.e.next ? { e: t.e.next, part: "a" } : best, unsure: true };
  if (best) return { do: "tell", hit: best, unsure: true };
  if (asks) missing(s);
  return c || (asks ? { do: "unknown", q: s } : null);
};

/* ---------- For the small conversations (talks.js) ---------- */
export const check = async (item, said) => {
  const p = pieces(said), l = told(item.points), fit = await read(l.flatMap((x) => p.map(() => x)), l.flatMap(() => p));
  return hits(item.points, said, fit && l.map((x, k) => Math.max(...fit.slice(k * p.length, (k + 1) * p.length))));
};
export const answerTo = async (said) => { let hit = await find(said); if (!(hit && hit.sure)) hit = await elsewhere(said) || hit; return hit && hit.sure && !hit.e.c ? tell(hit) : ""; };
// Main points out of an answer: its sentences, and the words in them that are rare here and don't stand in the question
const pointsOf = (q, text, most = 3) => { const ask = new Set(words(q)); return sentences(text).filter((x) => x.split(/\s+/).length > 3).slice(0, most).map((x) => ({ p: x.replace(/[.!?:]+$/, ""), ways: [], no: [], any: [...new Set(words(x))].filter((w) => w.length > 3 && !ask.has(w)).sort((a, b) => (book ? book.rare(b) - book.rare(a) : 0)).slice(0, 4) })); };
const item = (e, kind = "check") => {
  const q = e.k === "q" ? e.q[0] : e.k === "k" ? `${e.q[0][0].toUpperCase()}${e.q[0].slice(1)}, in your own words?` : `What do you know about this: ${e.h}? Say the main idea.`, full = e.full || e.a;
  return { kind, topic: nameOf(e), h: e.h, q, full, points: pointsOf(q, full) };
};
const count = (x) => x.split(/\s+/).length;
const questions = () => {
  if (!book) return []; if (book.quiz.length) return book.quiz; if (book.made) return book.made;
  const ask = book.list.filter((e) => e.k === "q" && /\?$/.test(e.q[0]) && count(e.q[0]) < 45 && count(e.full) > 5 && count(e.full) < 75 && !/^\(?[a-e]\b[).:]?/i.test(e.full) && !/\bA\. .+\bB\. /.test(e.q[0])).map((e) => item(e));
  const idea = book.list.filter((e) => e.k === "h" && count(e.a) > 11 && count(e.a) < 70).map((e) => item(e));
  return (book.made = ask.length > 2 ? ask : [...ask, ...idea]);
};
export const quizOf = (name) => (book && book.quiz.find((x) => x.topic === name)) || (book && book.list.filter((e) => !e.c && nameOf(e) === name).map((e) => item(e)).find((x) => x.points.length)) || null;
// An interview: the written ones (mock/) that belong to this chapter have the points of a good answer
export const interviewItems = async (most) => {
  await open(); const own = pickQuiz("interview", "", most); if (own.length) return own;
  const id = (/^#mock\/([\w-]+)/.exec(location.hash) || [])[1], list = await json("mock/index.json") || [], m = id ? { id } : list.filter((x) => slug && x.read.includes(slug)).sort((a, b) => a.read.indexOf(slug) - b.read.indexOf(slug) + Math.random() / 2)[0];
  const md = m && await get(`mock/${m.id}.md`, "text"); if (!md) return pickQuiz("check", "", most);
  return md.split(/^## Q\d+ · /m).slice(1).map((x) => {
    const q = x.split("\n")[0].trim(), part = (name) => (new RegExp(`^### ${name}\\s*\\n([\\s\\S]*?)(?=^#|$(?![\\s\\S]))`, "m").exec(x) || ["", ""])[1].trim();
    let full = ""; sentences(part("Good answer").replace(/[*_`]/g, "").replace(/\s+/g, " ")).every((y) => (count(full + y) < 95 ? (full += " " + y) : ""));
    return { kind: "interview", topic: q, q, full: full.trim(), points: part("Points").split("\n").map((l) => l.replace(/^- /, "").trim()).filter(Boolean).slice(0, 4).flatMap((l) => pointsOf(q, l + ".", 1)) };
  }).filter((x) => x.full && x.points.length).slice(0, most);
};
export const entry = (name) => book && book.list.find((e) => nameOf(e) === name);
// A keyword has only one or two sentences. To teach it, take what a chapter says about it too
const fuller = async (e, q) => { if (e.k !== "k") return e; const b = await open(), l = [...(b ? b.rank(`what is ${q}`).slice(0, 12).filter((x) => x.e.k === "h").slice(0, 3) : [])], hit = (await judge(`what is ${q}`, l))[0], h = hit && hit.s >= 0.55 ? hit : await elsewhere(`explain ${q}`, (x) => x.k !== "k"); return h && h.s >= 0.5 && h.e.a !== e.a ? { ...e, s: h.e.a, eg: h.e.eg } : e; };
// The entry for "teach me about ..." and how sure it is; without a name: what we just talked about. also: other ways the name may have been heard
export const entryFor = async (q, also = []) => {
  const t = fresh(); if (!q) return t && !t.e.c ? { e: t.e, sure: true } : null;
  // Sure only when a name that was heard really stands there: "casting" (caching) was taken for "calling"
  const has = (e, x) => { const all = words([e.h, ...e.q, e.a].join(" ")), l = words(x); return l.length && l.every((w) => all.some((h) => h.slice(0, 5) === w.slice(0, 5) || w.length > 3 && w.length < 5 && h.startsWith(w))); };
  const ways = [q, ...also], ok = (hit) => hit && !hit.e.c && hit.s >= 0.5 && ways.some((x) => has(hit.e, x)), near = await find(...ways.map((x) => `what is ${x}`)); if (ok(near)) return { e: await fuller(near.e, q), sure: true };
  const far = await anywhere(...ways.map((x) => `what is ${x}`)); if (ok(far)) return { e: await fuller(far.e, q), sure: true, far: true };
  return near && near.maybe && !near.e.c ? { e: near.e, sure: false } : far && far.maybe ? { e: far.e, sure: false, far: true } : null;
};
// A topic as it stands in "we talked about ..."; "" when it is a longer question
export const known = (topic) => { const t = topic.replace(/^(?:what (?:is|are|does)|who (?:is|are)) /i, "").replace(/ (?:do|mean)$/, "").replace(/^difference/, "the difference"); return /^(?:how|when|which|why|if|what|who)\b/i.test(t) ? "" : t; };

// What you asked and how it went. Only in this browser: { topic: { page, d: last day, n: how often, ok } }, and questions without an answer
const KEY = "lab-talk", day = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const memory = () => ({ asked: {}, missed: [], ...store.get(KEY, {}) }), keep = (m) => store.set(KEY, m);
export const remember = (topic, ok, page = slug) => {
  const m = memory(), x = m.asked[topic] || { n: 0, ok: 0 }; m.asked[topic] = { page, d: day(), n: x.n + 1, ok: ok == null ? x.ok : Math.max(-1, Math.min(3, x.ok + ok)) };
  const all = Object.entries(m.asked); if (all.length > 80) m.asked = Object.fromEntries(all.slice(-80)); keep(m);
};
const missing = (q) => { const m = memory(); if (!m.missed.some((x) => x.q === q)) m.missed = [...m.missed, { q, page: slug, d: day() }].slice(-60); keep(m); };
export const missed = () => memory().missed;
export const clearMissed = () => { const m = memory(); m.missed = []; keep(m); };
// Asked on another day and not yet known well: the weakest first
const old = () => { const m = memory(), t = day(); return Object.entries(m.asked).filter(([, a]) => a.page === slug && a.d !== t && a.ok < 2).sort((a, b) => a[1].ok - b[1].ok).map(([k]) => quizOf(k)).filter(Boolean); };
export const due = () => { const m = memory(); return m.day === day() ? null : old()[0] || null; };
export const offered = () => { const m = memory(); m.day = day(); keep(m); };
export const again = () => { const m = memory(); return old()[0] || Object.entries(m.asked).filter(([, a]) => a.page === slug).sort((a, b) => a[1].ok - b[1].ok).map(([k]) => quizOf(k)).find(Boolean) || null; };
// Questions: about this heading first, the ones you know least first
export const pickQuiz = (kind, h, n) => { const m = memory(), ok = (x) => (m.asked[x.topic] || { ok: 0 }).ok + ((m.asked[x.topic] || {}).d === day() ? 0.5 : 0); return questions().filter((x) => x.kind === kind).map((x) => [ok(x) + (h && x.h === h ? 0 : 1) + Math.random() * 0.4, x]).sort((a, b) => a[0] - b[0]).slice(0, n).map((x) => x[1]); };
