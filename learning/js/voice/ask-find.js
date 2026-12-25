/* Finds the answer to a question of the learner in the answer book of a chapter (ask-make.js, and explain/ask/<chapter>.json where one was written).
   First the same words choose about 16 answers, which works at once. Then a small open model (ask-worker.js) reads the question with each of them */
const STOP = new Set("a an the is are was were be been do does did what why how when who whom which where it its that this these those of to in on for and or can could would should will i me my we you they he she them his her not with from at by as about tell give say please there their our us have has had if so than then any some actually want know one doubt question ask also just like really exactly mean basically chapter course track page lesson".split(" "));
const stem = (w) => w.length > 4 ? w.replace(/ies$/, "y").replace(/(?:ing|ed|es|s)$/, "") : w.length > 3 ? w.replace(/s$/, "") : w;
export const words = (s) => (s.toLowerCase().replace(/['’]/g, "").match(/[a-z0-9]+/g) || []).filter((w) => !STOP.has(w)).map(stem);

// Small talk before the question: "actually I want to know, ..."
const LEAD = /^(?:(?:hey|hi|hello|ok|okay|so|well|um|uh|actually|basically|sir|madam|ma'am|teacher|please|sorry|wait|listen|see|look|and|but|also|then|now|one (?:more )?(?:doubt|question|thing)|i have (?:a|one) (?:doubt|question)|my (?:doubt|question) is|quick question|just|(?:can|could|will|would) you (?:please )?(?:tell|explain|say)(?: to)? ?(?:me)?|(?:please )?(?:tell|explain)(?: to)? me|i (?:just )?(?:want|wanted|would like|need) to (?:know|ask|understand)|i am asking|i was wondering|do you know|you know)[ ,.:]+)+/i;
// "As a solution architect, ..." and "If the interviewer asks ..." say nothing about the question itself
const ROLE = /^(?:as an? (?:senior |lead |principal |cloud |azure |aws |software |solutions? )*(?:architect|engineer|developer|lead|consultant)\b,?|(?:suppose|imagine|what if|if) (?:the|an) interviewer asks(?: (?:me|you))?\b[,:]?)\s*/i;
export const bare = (s) => { const t = (s.trim().replace(ROLE, "") || s).trim().replace(/[?!.]+$/, ""), b = t.replace(LEAD, "").trim(); return b.split(" ").length > 1 || !t.includes(" ") ? b : t; };

// Signs of pasted lists: "Step 3 — How ...", "├── IAM → Who can access?"
const OPEN = "What|How|Why|Which|Where|When|Who|Can|Does|Do|Is|Are|Has|Have|Should|Would";
export const tidy = (s) => !/^\p{Lu}\p{Ll}+ (?:What|How|Why)\b|[│├└┬┴┼|↓•▪●⭐→“”=—\uE000-\uF8FF\uFFFD]|\p{L}[:)]?(?:What|How|Why|Which|Where|Has)\b/u.test(s) ? s : s
  .replace(/[│├└┬┴┼─|↓•▪●⭐\uE000-\uF8FF\uFFFD]+/g, " . ").replace(new RegExp(`([a-z)])((?:${OPEN})\\b)`, "g"), "$1. $2").replace(new RegExp(`:(?=(?:${OPEN})\\b)`, "g"), ". ")
  .replace(/\b(?:Step|Part|Phase) \d+\s*[—–:.-]\s*/g, "").replace(/\s*(?:→|=>|->|[—=]\s*(?=[“"]))\s*/g, ": ").replace(/[“”"]/g, " ").replace(/\s+/g, " ").replace(/^[\s.,;:]+/, "").replace(new RegExp(`^(?:[\\w/&-]+ ){1,3}(?=(?:${OPEN})\\b)`), "").trim() || s;
// The question at the end of a long text: "We have 3 services ... How would you design it?"
export const heart = (s) => {
  const l = s.split(/[.!?]\s+|\s—\s/).map((x) => x.trim()).filter((x) => /\p{L}/u.test(x)); if (l.length < 2 && s.split(" ").length < 19) return s;
  let q = l.pop(); while (l.length && words(q).length < 2 && q.split(" ").length < 40) q = `${l.pop()}. ${q}`;
  // Spoken without a break: from the last "how", "what", "why" or "which" that has something behind it
  if (q.split(" ").length > 18) { const at = [...q.matchAll(/\b(?:what|how|why|which)\b/gi)].map((m) => m.index).reverse().find((k) => words(q.slice(k)).length > 1); if (at) q = q.slice(at); }
  return q;
};
// Nearly the same words as a question that was written down: then its answer is the right one. A new word ("SNS" for "SQS") makes it another question
const tokens = (x) => x.toLowerCase().replace(/['’]/g, "").match(/[a-z0-9]+/g) || [];
export const same = (s, q) => { const a = tokens(s), b = tokens(q), w = new Set(words(q)); return a.length > 2 && b.length > 2 && words(s).every((x) => w.has(x)) && 2 * a.filter((x) => b.includes(x)).length / (a.length + b.length) >= 0.9; };

// The products and names a question is about. An answer that never says them is about something else ("Lambda concurrency" isn't EF Core).
// Each: how it is said, and what counts as the same in the answer
const NAMES = [["lambda"], ["s3"], ["ec2"], ["rds"], ["ecs"], ["eks", "eks|kubernetes"], ["aks", "aks|kubernetes"], ["fargate"], ["sns"], ["sqs"], ["eventbridge"], ["kinesis"], ["dynamodb"], ["elasticache"], ["cloudfront"], ["route 53"], ["cloudwatch"], ["cloudtrail"], ["guardduty"], ["kms"], ["iam"], ["cni"],
  ["apim|api management"], ["app service"], ["container apps?"], ["functions", "functions?"], ["service bus"], ["event grid"], ["event hubs?"], ["cosmos"], ["redis"], ["blob"], ["key vault"], ["front door"], ["application gateway"], ["ai search", "ai search|foundry iq"], ["openai", "openai|gpt|foundry"], ["pinecone"], ["logic apps?"], ["data lake"],
  ["kubernetes|k8s", "kubernetes|k8s|aks|eks|pods?"], ["pods?"], ["docker", "docker|containers?|images?"], ["keda"], ["helm"], ["jwt", "jwt|tokens?"], ["rbac"], ["abac"], ["saga"], ["grpc"], ["kafka"], ["rag"], ["embeddings?"], ["idempoten\\w*"], ["on prem\\w*|on premises", "on prem\\w*|own servers?|own data cent\\w+|office|old|move[sd]?|migrat\\w*"], ["net framework"], ["ef core"], ["graphql"], ["signalr"], ["terraform"]]
  .map(([a, b]) => [new RegExp(`\\b(?:${a})\\b`), new RegExp(`\\b(?:${b || a})\\b`)]);
const flat = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ");
export const namesIn = (s) => { const t = flat(s); return NAMES.filter(([a]) => a.test(t)); };
// How much an answer loses because it never says the names of the question, or speaks of the other cloud only: 0 to 0.3
const AWS = /\b(?:aws|amazon)\b/, AZURE = /\b(?:azure|entra)\b/;
export const lost = (said, names, e) => {
  if (e.k === "k") return 0;                             // a definition: "deployment slot" needn't say App Service
  const q = flat(said), t = flat(`${e.slug || ""} ${e.h || ""} ${e.q.join(" ")} ${e.a} ${e.more || ""}`), other = AWS.test(q) && !AZURE.test(q) && AZURE.test(t) && !AWS.test(t) || AZURE.test(q) && !AWS.test(q) && AWS.test(t) && !AZURE.test(t);
  const n = names.filter(([, b]) => !b.test(t)).length; return Math.min(0.3, (other ? 0.2 : 0) + (n ? 0.08 + 0.17 * n / names.length : 0));
};

// A short question that points back: "why is that", "who uses it", "and retry"
const BACK = /\b(?:it|its|that|this|he|she|they|them|him|her|his|their|those|these)\b/i;
export const pointsBack = (s) => { const n = s.trim().split(/\s+/).length; return n < 10 && BACK.test(s) || n < 6 && /^(?:and|but|or|what about|how about)\b/i.test(s.trim()) || n < 5 && !words(s).length; };

// Which main points were said? Each point has word beginnings (any), other ways to say it (ways) and what people say who got it wrong (no).
// Measured with 224 answers of another writer: 91 of 100 points judged right; 12 of 100 points that weren't said count as said. So the page always says the full answer too
export const pieces = (said) => [...new Set([said, ...said.split(/[.,;]|\b(?:and|so|because|but|then|which)\b/i)].map((x) => x.trim()).filter((x) => x.split(/\s+/).length > 2 || x === said))];
const plain = (s) => s.toLowerCase().replace(/[^a-z0-9' ]/g, " ").replace(/\s+/g, " ");
export const told = (points) => points.flatMap((p) => [p.p, ...p.ways, ...p.no]);
// fit = how well each of these sentences fits to what you said (from the model), about -11 (not at all) to 10
export const hits = (points, said, fit = null) => {
  const t = ` ${plain(said)} `; let k = 0;
  return points.map((p) => {
    const w = p.any.filter((x) => t.includes(" " + plain(x))).length; if (!fit) return w > 0;
    const yes = Math.max(...fit.slice(k, k += 1 + p.ways.length)), no = Math.max(-99, ...fit.slice(k, k += p.no.length));
    return yes - 0.5 * Math.max(0, no - yes) + 4 * Math.min(2, w) >= -3;
  });
};
const far = (a, b) => { let row = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(n[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = n; } return row[b.length]; };

export const makeBook = (list) => {
  const docs = list.map((e) => ({ q: e.q.map((x) => words(x)), all: new Set(words(`${e.h || ""} ${e.q.join(" ")} ${e.a}`)) })), df = new Map();
  docs.forEach((d) => d.all.forEach((w) => df.set(w, (df.get(w) || 0) + 1)));
  const idf = (w) => Math.log(1 + (docs.length + 0.5) / ((df.get(w) || 0) + 0.5));
  // How many of the important words are the same, 0 to 1. A word nobody wrote here counts against it
  const lex = (ws, k) => {
    if (!ws.length) return 0; const total = ws.reduce((a, w) => a + idf(w), 0); let best = 0;
    for (const q of docs[k].q) { const set = new Set(q), hit = ws.filter((w) => set.has(w)).reduce((a, w) => a + idf(w), 0), own = q.reduce((a, w) => a + idf(w), 0); best = Math.max(best, 2 * hit / (total + own || 1)); }
    const all = docs[k].all, part = ws.reduce((a, w) => a + (all.has(w) ? idf(w) : 0), 0) / total; return Math.max(0.7 * best + 0.3 * part, 0.6 * part);
  };
  const known = new Set(list.flatMap((e) => `${e.h || ""} ${e.q.join(" ")} ${e.a}`.toLowerCase().match(/[a-z0-9']+/g) || []));
  return {
    list, rare: idf,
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
    // The best answers by their words alone: [{ e, s: 0 to 1 }]
    rank(text) { const ws = [...new Set(words(text))]; return list.map((e, k) => ({ e, s: e.k === "q" && e.q.some((q) => same(text, q)) ? 1 : lex(ws, k) })).sort((a, b) => b.s - a.s); },
  };
};
