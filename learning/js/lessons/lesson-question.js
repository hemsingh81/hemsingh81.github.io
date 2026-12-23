/* One question at the end of each lesson. Nothing is written for it: the questions come from the chapter itself
   and from its spoken explanations (explain/<page>.json and .blocks.json) */
import { esc } from "lab/core";
import { title, plain, sizeOf, DULL } from "lab/lesson-cut";

const STOP = new Set("about after again also another because been before being between both could does doing down each even every from have having here into just like made make makes many more most much must need only other over same should some such than that their them then there these they thing things this those through under until used uses using very want were what when where which while will with would your answer question show".split(" "));
const wordsOf = (t) => new Set((t.toLowerCase().match(/[a-z][a-z0-9-]{3,}/g) || []).filter((w) => !STOP.has(w)).map((w) => w.replace(/(ing|ed|es|s)$/, "")));
const textOf = (html) => { const d = document.createElement("div"); d.innerHTML = html; return d.textContent; };
// The questions of the chapter, each at the part that explains its subject
export const place = (parts, qs) => {
  const sets = parts.map((p) => wordsOf(p.els.map((e) => e.textContent).join(" "))), inN = (w) => sets.reduce((n, s) => n + s.has(w), 0);
  const out = parts.map(() => []);
  qs.forEach((q) => {
    const own = q.full ? parts.findIndex((p) => p.heads.some((h) => h.id === q.sec)) : -1;
    if (own >= 0) return out[own].push([1, q]);
    const ws = [...wordsOf(textOf(q.q))].filter((w) => inN(w)), all = ws.reduce((n, w) => n + 1 / inN(w), 0); if (ws.length < 3) return;
    const score = sets.map((s) => ws.reduce((n, w) => n + (s.has(w) ? 1 / inN(w) : 0), 0) / all);
    // The part that holds the question itself always fits best, so it doesn't count
    const home = parts.findIndex((p) => p.els.some((e) => e.textContent.includes(textOf(q.q).trim().slice(0, 60))));
    score[0] *= 0.6;                              // the start only names the topics, it doesn't teach them
    let k = -1; score.forEach((s, j) => { if (j !== home && (k < 0 || s > score[k])) k = j; });
    if (k >= 0 && score[k] > 0.42 && (home < 0 || k < home)) out[k].push([score[k], q]);
  });
  return out.map((l) => l.sort((a, b) => b[0] - a[0]).map(([, q]) => q));
};
const LOOSE = /^(all|each|both|these|those|they|this|that|it|one|the (first|second|last|other)s?)\b/i;
const simple = (q, a, say) => ({ kind: "say", how: "Say it aloud, not only in your head. One or two sentences are enough.", q: `<p><strong>${q}</strong></p>`, a: a || "", say: say || q });
const short = (t) => { const s = t.replace(/\s+/g, " ").trim(); if (s.length <= 420) return s; const c = s.slice(0, 420), e = Math.max(c.lastIndexOf(". "), c.lastIndexOf("? ")); return e > 100 ? c.slice(0, e + 1) : c.slice(0, c.lastIndexOf(" ")) + "."; };
export const askFor = (part, k, own, why, talk, name, last) => {
  // The biggest topic of the part that has an explanation: its first paragraph is the idea in simple words
  let best = null;
  part.heads.forEach((h, j) => {
    const t = why && why.get(h), first = t && t.split("\n")[0].trim(), n = first ? first.split(/\s+/).length : 0;
    if (n < 14 || n > 110 || DULL.test(plain(title(h)))) return;
    let w = 0; for (let e = h.nextElementSibling; e && part.els.includes(e) && !/^H[234]$/.test(e.tagName); e = e.nextElementSibling) w += sizeOf(e);
    if (!best || w > best.w) best = { w, h, first };
  });
  const tell = best && { kind: "say", h: best.h, q: `<p><strong>${esc(plain(title(best.h)))}</strong></p>`, a: `<p>${esc(best.first)}</p>`, say: `Now tell me in your own words, and say it aloud: ${plain(title(best.h)).replace(/[?.:]+$/, "")}. What is the main idea?` };
  const q = own[0] && { kind: "ask", key: own[0].key, q: own[0].q, a: own[0].a, say: short(textOf(own[0].q)) };
  if (last) return simple("What will you remember from this chapter? Say three things.", "", "That was the last part. What will you remember from this chapter? Say three things aloud.");
  if (!k && !tell && !q) return simple(`What do you already know about “${esc(name)}”?`, "", `Before we go deeper: what do you already know about ${name}? Say it in two sentences. It's fine if it's only a guess.`);
  if (k % 2 ? tell || q : q || tell) return k % 2 ? tell || q : q || tell;
  // Else a question from the spoken texts of a diagram, a table or a list
  for (const [el, t] of talk || []) {
    const m = part.els.some((e) => e.contains(el)) && t.b.split(/(?<=[.?!])\s+/).filter((s) => /\?$/.test(s) && s.split(" ").length > 6)[0], a = t.a.split("\n")[0];
    if (m && a && !LOOSE.test(a)) return { kind: "ask", q: `<p><strong>${esc(m)}</strong></p>`, a: `<p>${esc(a)}</p>`, say: m };
  }
  const h4 = part.heads.filter((h) => h.tagName === "H4" && !DULL.test(plain(title(h))))[0], t4 = h4 && esc(plain(title(h4)));
  if (h4) return simple(t4, "", `Now tell me in your own words, and say it aloud: ${plain(title(h4)).replace(/[?.:]+$/, "")}. What is the main idea?`);
  if (part.els.some((e) => e.matches("details") || e.querySelector("details"))) return simple("Which question in this part was the hardest for you? Give the answer once more, without looking.");
  const hs = part.heads.map((h) => plain(title(h))).filter((t) => !DULL.test(t)).slice(0, 5);
  return { kind: "say", q: "<p><strong>What was the most important point in this part?</strong></p>", a: hs.length ? `<p>You've just read about:</p><ul>${hs.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : "", say: "What was the most important point in this part? Say it aloud in one sentence." };
};
