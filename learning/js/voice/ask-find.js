/* Finds the answer to a question of the learner in the answer book of the chapter (explain/ask/<chapter>.json).
   Every entry has several ways to ask (q), so the question is compared with questions. Two views together: the same words
   (works at once, without any model) and the same meaning (a small open model, ask-worker.js, gives each sentence as numbers) */
const STOP = new Set("a an the is are was were be been do does did what why how when who whom which where it its that this these those of to in on for and or can could would should will i me my we you they he she them his her not with from at by as about tell give say please there their our us have has had if so than then any some actually want know one doubt question ask also just like really exactly mean basically chapter course track page lesson".split(" "));
const stem = (w) => w.length > 4 ? w.replace(/ies$/, "y").replace(/(?:ing|ed|es|s)$/, "") : w.length > 3 ? w.replace(/s$/, "") : w;
export const words = (s) => (s.toLowerCase().replace(/['’]/g, "").match(/[a-z0-9]+/g) || []).filter((w) => !STOP.has(w)).map(stem);

// Small talk before the question: "actually I want to know, ..."
const LEAD = /^(?:(?:hey|hi|hello|ok|okay|so|well|um|uh|actually|basically|sir|madam|ma'am|teacher|please|sorry|wait|listen|see|look|and|but|also|then|now|one (?:more )?(?:doubt|question|thing)|i have (?:a|one) (?:doubt|question)|my (?:doubt|question) is|quick question|just|(?:can|could|will|would) you (?:please )?(?:tell|explain|say)(?: to)? ?(?:me)?|(?:please )?(?:tell|explain)(?: to)? me|i (?:just )?(?:want|wanted|would like|need) to (?:know|ask|understand)|i am asking|i was wondering|do you know|you know)[ ,.:]+)+/i;
export const bare = (s) => { const t = s.trim().replace(/[?!.]+$/, ""), b = t.replace(LEAD, "").trim(); return b.split(" ").length > 1 || !t.includes(" ") ? b : t; };

// A short question that points back: "why is that", "who uses it", "and retry"
const BACK = /\b(?:it|its|that|this|he|she|they|them|him|her|his|their|those|these)\b/i;
export const pointsBack = (s) => { const n = s.trim().split(/\s+/).length; return n < 10 && BACK.test(s) || n < 6 && /^(?:and|but|or|what about|how about)\b/i.test(s.trim()) || n < 5 && !words(s).length; };

// Which main points were said? Each point has word beginnings (any), other ways to say it (ways) and what people say who got it wrong (no).
// near(list) gives how near each sentence is to what you said (from the model); null: the words alone decide.
// Measured with 224 answers of another writer: 89 of 100 points judged right; 9 of 100 points that weren't said count as said. So the page always says the full answer too
export const pieces = (said) => [...new Set([said, ...said.split(/[.,;]|\b(?:and|so|because|but|then|which)\b/i)].map((x) => x.trim()).filter((x) => x.split(/\s+/).length > 2 || x === said))];
const plain = (s) => s.toLowerCase().replace(/[^a-z0-9' ]/g, " ").replace(/\s+/g, " ");
export const told = (points) => points.flatMap((p) => [p.p, ...p.ways, ...p.no]);
export const hits = (points, said, near = null) => {
  const t = ` ${plain(said)} `; let k = 0;
  return points.map((p) => {
    const w = p.any.filter((x) => t.includes(" " + plain(x))).length; if (!near) return w > 0;
    const yes = Math.max(...near.slice(k, k += 1 + p.ways.length)), no = Math.max(...near.slice(k, k += p.no.length));
    return (w > 1 || no - yes <= 0.08) && yes + 0.2 * Math.min(2, w) >= 0.6;
  });
};

// A number that changes when the sentences change: are the stored meanings (explain/ask/<chapter>.bin) still right?
export const stamp = (l) => { let h = 5381; for (const c of l.join("\n")) h = (h * 33 ^ c.codePointAt(0)) >>> 0; return h; };
const far = (a, b) => { let row = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(n[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = n; } return row[b.length]; };

export const makeBook = (list) => {
  const docs = list.map((e) => ({ q: e.q.map((x) => words(x)), all: words(`${e.h || ""} ${e.q.join(" ")} ${e.a}`) })), df = new Map();
  docs.forEach((d) => new Set(d.all).forEach((w) => df.set(w, (df.get(w) || 0) + 1)));
  const idf = (w) => Math.log(1 + (docs.length + 0.5) / ((df.get(w) || 0) + 0.5));
  // How many of the important words are the same, 0 to 1. A word nobody wrote here counts against it
  const lex = (ws, k) => {
    if (!ws.length) return 0; const total = ws.reduce((a, w) => a + idf(w), 0); let best = 0;
    for (const q of docs[k].q) { const set = new Set(q), hit = ws.filter((w) => set.has(w)).reduce((a, w) => a + idf(w), 0), own = q.reduce((a, w) => a + idf(w), 0); best = Math.max(best, 2 * hit / (total + own || 1)); }
    const all = new Set(docs[k].all); return 0.7 * best + 0.3 * ws.filter((w) => all.has(w)).reduce((a, w) => a + idf(w), 0) / total;
  };
  const known = new Set(list.flatMap((e) => `${e.h || ""} ${e.q.join(" ")} ${e.a}`.toLowerCase().match(/[a-z0-9']+/g) || []));
  const at = []; list.forEach((e, k) => e.q.forEach(() => at.push(k)));
  return {
    // For the model: all the questions, then all the answers
    list, sentences: [...list.flatMap((e) => e.q), ...list.map((e) => e.a)],
    // Words that were heard wrongly: "check out crack" -> "checkout crash". Only to words of this book; null when nothing changes
    mend(text) {
      const ws = text.toLowerCase().replace(/[^a-z0-9' ]/g, " ").split(/\s+/).filter(Boolean), out = [];
      for (let k = 0; k < ws.length; k++) {
        const w = ws[k], two = w + (ws[k + 1] || ""); if (ws[k + 1] && two.length > 5 && known.has(two)) { out.push(two); k++; continue; }
        if (known.has(w) || w.length < 4 || STOP.has(w)) { out.push(w); continue; }
        let best = w, top = w.length > 4 ? 2.1 : 1.1; known.forEach((x) => { if (x[0] === w[0] && x.length > 3 && Math.abs(x.length - w.length) < 3) { const d = far(w, x) + (x[1] === w[1] ? 0 : 0.5); if (d < top) { top = d; best = x; } } }); out.push(best);
      }
      const s = out.join(" "); return s === ws.join(" ") ? null : s;
    },
    // near = how near the meaning of every sentence is (from the model), or null while there is no model
    rank(text, near = null, w = 0.3) {
      const ws = [...new Set(words(text))], m = new Array(list.length).fill(0); if (near) at.forEach((k, j) => { if (near[j] > m[k]) m[k] = near[j]; });
      return list.map((e, k) => { const l = lex(ws, k); return { e, k, l, m: m[k], s: near ? (1 - w) * m[k] + w * l + 0.15 * (near[at.length + k] - 0.35) : l }; }).sort((a, b) => b.s - a.s);
    },
  };
};
