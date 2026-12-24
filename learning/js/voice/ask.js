/* "Hey, why did the checkout crash?": answers questions about the chapter in natural words, and remembers what you talk about.
   The answers are written ahead (explain/ask/<chapter>.json, skill voice-commands), so nothing is invented. ask-find.js finds the right one,
   with the help of a small open model (ask-worker.js). Until that is loaded, or without a connection, the words alone decide */
import { V } from "lab/core";
import { makeBook, bare, pointsBack, stamp } from "lab/ask-find";

let book = null, slug = "", worker = null, ready = false, n = 0; const waits = new Map();
export const status = { p: 0, ready: false, error: "" };
const json = (f) => fetch(`explain/ask/${f}.json?v=${V}`).then((r) => (r.ok ? r.json() : [])).catch(() => []);
const drop = () => { if (worker) worker.terminate(); worker = null; ready = status.ready = false; waits.forEach((ok) => ok(null)); waits.clear(); };
export const loadBook = async (page) => {
  if (slug === page) return; slug = page; topic = null; drop(); book = null;
  const [own, common] = await Promise.all([json(page), json("common")]); if (slug !== page) return; if (!own.length) { slug = ""; return; }
  book = makeBook([...own, ...common]);
  if (navigator.connection && navigator.connection.saveData) return;          // the words alone must do
  try {
    worker = new Worker(`js/voice/ask-worker.js?v=${V}`, { type: "module" });
    worker.onmessage = ({ data: d }) => { if (d.p) status.p = d.p; else if (d.ready) ready = status.ready = true; else { if (d.error) status.error = d.error; const ok = waits.get(d.id); waits.delete(d.id); if (ok) ok(d.near || null); } };
    worker.onerror = (e) => { status.error = e.message || "no worker"; drop(); };
    worker.postMessage({ load: book.sentences, stamp: stamp(book.sentences), file: new URL(`explain/ask/${page}.bin?v=${V}`, location.href.split("#")[0]).href });
  } catch (e) { status.error = String(e); }
};
const near = (text) => !ready ? null : new Promise((ok) => { const id = ++n; waits.set(id, ok); worker.postMessage({ id, text }); setTimeout(() => { if (waits.delete(id)) ok(null); }, 1500); });

// What we talk about: a question that points back ("why is that") belongs to it
let topic = null; const FRESH = 4 * 60e3;
const fresh = () => topic && Date.now() - topic.t < FRESH ? topic : null;
const about = (e, part) => { topic = { e, part: e[part] ? part : "a", t: Date.now() }; };

const SURE = [0.5, 0.42], MAYBE = [0.4, 0.3];          // with the model, with the words alone
const SIMPLE = /\b(?:simpl\w*|eas(?:y|ier|ily)|(?:didn't|did not|don't|do not|not|can't) (?:understand|get|got|follow)|layman|in short|shorter|again)\b/i, EG = /\bexamples?\b|\bfor instance\b/i, MORE = /\b(?:more|else|detail|deeper|further|continue)\b|^(?:and |but )?why(?: is (?:that|it|this)(?: so)?| so| that)?$|^(?:and then|and|so what|what then|go on|really)$/i;
// What is left without the small words: the thing somebody asks about
const names = (s) => s.toLowerCase().replace(/\b(?:can|could|you|please|give|me|tell|show|say|explain|its?|this|that|of|for|an?|the|one|some|any|in|with|more|simply|simple|simpler|words?|way|language|easier|easy|easily|make|again|example|examples|another|daily|life|real|everyday|about|i|is|so|why|and|but|then|what|else|didn't|did|not|don't|do|understand|get|short|shorter|detail|details|on|go|to|know|want|bit|little|much|a|topic|lesson|section|part|paragraph|line|sentence|picture|diagram|table|whole|chapter|page|now|here|just|got|get|point|idea|bro|sir|yaar|completely|properly|clearly)\b/g, "").trim();
// A follow-up to the last answer: { e, part } or null
export const follow = (said) => {
  const t = fresh(), s = bare(said); if (!t || s.split(/\s+/).length > 9) return null; const e = t.e;
  const plain = pointsBack(s) || s.split(/\s+/).length < 6, left = names(s);
  if (!plain || left) return null;                     // it names something new: a question of its own
  if (EG.test(s)) return { e, part: "eg" };
  if (SIMPLE.test(s)) return { e, part: "s" };
  if (MORE.test(s)) return { e, part: "more" };
  return null;
};
// The best answer, how sure it is (s), and the second best (other). all = the sentence and other ways it may have been heard
export const find = async (...all) => {
  if (!book) return null; let top = null; const tried = new Set();
  for (const [k, said] of all.entries()) for (const [x, less] of [[said, k ? 0.05 : 0], [book.mend(bare(said)), 0.06]]) {
    if (!x || tried.has(x)) continue; tried.add(x); const hit = await look(x); hit.s -= less; if (!top || hit.s > top.s) top = hit;
  }
  const k = ready ? 0 : 1; return { ...top, sure: top.s >= SURE[k], maybe: top.s >= MAYBE[k] };
};
const look = async (said) => {
  const s = bare(said), t = fresh(), back = t && !t.e.c && pointsBack(s);
  let r = book.rank(s, await near(s));
  const who = /\b(?:he|she|him|her|his|it|its|they|them)\b/i.test(s);
  if (back && (who || r[0].s < 0.85)) { const q = `${t.e.q[0]} ${s}`, w = book.rank(q, await near(q)); if (w[0].s > r[0].s - 0.05 && (who || !(w[0].e === t.e && r[0].e !== t.e && r[0].s > 0.6))) r = w; }
  const best = r[0], next = r[1], again = back && best.e === t.e && t.part === "a" && best.e.more;          // the same answer twice helps nobody
  const part = EG.test(s) && best.e.eg ? "eg" : SIMPLE.test(s) && best.e.s ? "s" : again ? "more" : "a";
  return { e: best.e, part, s: best.s, other: next.s > best.s - 0.12 ? { e: next.e, part: "a" } : null };
};
export const tell = (hit) => { about(hit.e, hit.part); topic.other = hit.other || null; return hit.e[hit.part] || ""; };

// A sentence for the page (c = the command that was understood, or null): is it a question about the chapter? Gives the command to do
const ASKS = /^(?:what|why|who|whom|whose|when|where|which|how|is|are|was|were|do|does|did|can|could|should|will|would|has|have|had|am|describe|explain|difference|define|and|but|teach|give|tell)\b/i, GO = /\b(?:show|take|bring|go)(?: me)?(?: to)? (?:it|that|this|there|the place|that place|that part)(?: (?:on|in) the (?:page|chapter|screen))?$|\bwhere (?:is|does) (?:it|that|this) (?:stand|written|come|on the page|in the chapter)\b/i;
export const route = async (said, c, others = []) => {
  if (!book) return c;
  const s = bare(said), t = fresh(), soft = !c || c.do === "guess" || c.own || c.or, many = s.split(/\s+/).length;
  // Just now you heard an answer: "explain it", "an example" belong to it, not to the lesson
  const now = t && Date.now() - t.t < t.e[t.part].length * 70 + 25e3;
  // "no, the other one": the second best answer
  if (now && t.other && /^(?:no|nope|not that|wrong|that's wrong|i didn't (?:mean|ask) that|(?:no )?(?:not that )?(?:tell me )?the other(?: one)?|other one|something else)$/i.test(s.replace(/[,.]/g, ""))) return { do: "tell", hit: t.other };
  if (now && !t.e.c && GO.test(s) && t.e.h) return { do: "open", q: t.e.h, heard: s };
  if (t && !t.e.c && (soft || now && /^(?:explain|example|what|search)$/.test(c.do) && !c.fig)) { const f = follow(said); if (f) return { do: "tell", hit: f }; }
  if (!(soft || c.do === "what" || c.do === "search" && ASKS.test(s) || many > 3 && ASKS.test(s))) return c;
  const hit = await find(said, ...others); if (!hit) return c;
  // A command that was understood wins, unless the sentence is clearly a question that stands in the book. Small talk never wins against a command
  const cmd = c && c.do !== "guess" ? c.do : "", clear = !cmd ? 0 : /^(?:what|search)$/.test(cmd) ? 0.17 : /^(?:explain|example)$/.test(cmd) && !c.fig && names(s) ? 0.05 : many > 7 && /^(?:where|left)$/.test(cmd) ? 0.12 : ASKS.test(s) && many > 5 ? 0.2 : cmd === "explain" ? 0.35 : 0.5;
  if (hit.s >= SURE[ready ? 0 : 1] + clear && !(clear && hit.e.c)) return { do: "tell", hit };
  if (cmd === "what" && hit.maybe && !hit.e.c) return { ...c, hit: { ...hit, sure: hit.s > 0.6 } };       // no keyword with this name: then this answer
  if (c && c.do !== "guess") return c;
  if (hit.maybe && !hit.e.c) return { do: "tell", hit, ask: true };
  return c || (many > 2 && ASKS.test(said.trim()) || ASKS.test(s) && many > 2 ? { do: "unknown", q: s } : null);
};
