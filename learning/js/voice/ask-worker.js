/* Works beside the page, so nothing stands still while it thinks.
   1. The reader: ms-marco-MiniLM-L-6-v2 (Apache-2.0, 23 MB), a small open model that reads a question and an answer together and says
      how well they fit. It runs in this browser, on the processor. Your words never leave the device because of it.
      The browser keeps the files, so they are downloaded once.
   2. The finder by meaning: all-MiniLM-L6-v2 (Apache-2.0, 23 MB) turns a question into numbers, and learning/meaning.bin (tools/build-meaning.py)
      has the numbers of every section. Near numbers, near meaning: "stop charging twice" finds idempotency.
   3. The list of all headings of the site (explain/ask/site.txt, tools/ask-site.mjs): which chapters speak about something? */
const LIB = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2", MODEL = "Xenova/ms-marco-MiniLM-L-6-v2";
const MEAN = "Xenova/all-MiniLM-L6-v2", HERE = new URL("../../", import.meta.url), VER = new URL(import.meta.url).search;
let tok = null, model = null, site = null, near = null, able = false, text = null;
const load = async () => {
  const { AutoTokenizer, AutoModelForSequenceClassification, env } = await import(LIB); env.allowLocalModels = false; const get = {};
  const progress_callback = (p) => { if (p.status === "progress" && p.total) { get[p.file] = [p.loaded, p.total]; const v = Object.values(get); postMessage({ p: v.reduce((a, x) => a + x[0], 0) / Math.max(23e6, v.reduce((a, x) => a + x[1], 0)) }); } };
  [tok, model] = await Promise.all([AutoTokenizer.from_pretrained(MODEL), AutoModelForSequenceClassification.from_pretrained(MODEL, { dtype: "int8", device: "wasm", progress_callback })]);
  await read(["warm up"], ["This is the first sentence, so that the next one is fast."]); postMessage({ ready: true });
};
// Pairs of about the same length together: short ones don't wait for long ones
const read = async (a, b) => {
  const out = new Array(a.length), by = b.map((t, k) => [t.length + a[k].length, k]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  for (let k = 0; k < by.length; k += 8) { const l = by.slice(k, k + 8), { logits } = await model(tok(l.map((j) => a[j]), { text_pair: l.map((j) => b[j]), padding: true, truncation: true, max_length: 128 })); l.forEach((j, n) => { out[j] = logits.data[n]; }); }
  return out;
};
/* ---------- By meaning ---------- */
const file = (f, kind) => fetch(new URL(f + VER, HERE)).then((r) => (r.ok ? r[kind]() : Promise.reject(new Error("no " + f))));
const loadNear = () => near || (near = (async () => {
  const [{ AutoTokenizer, AutoModel, env }, buf] = await Promise.all([import(LIB), file("meaning.bin", "arrayBuffer")]); env.allowLocalModels = false;
  const [t, m] = await Promise.all([AutoTokenizer.from_pretrained(MEAN), AutoModel.from_pretrained(MEAN, { dtype: "int8", device: "wasm" })]);
  const k = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, k))), { n, d } = h; let at = 4 + k; const take = (T, c) => { const a = new T(buf, at, c); at += a.byteLength; return a; };
  const mu = take(Float32Array, 384), P = take(Float32Array, 384 * d), ids = take(Uint32Array, n), vec = take(Int8Array, n * d), of = new Uint16Array(n); let i = 0; h.pages.forEach(([, c], p) => { of.fill(p, i, i += c); });
  able = true;
  // The sections with the nearest meaning: [[row, how near]], the nearest first. page: only of this one
  const where = (r) => [h.pages[of[r]][0], ids[r], r];
  return Object.assign(async (q, most, page) => {
    const { last_hidden_state: o } = await m(await t(q, { truncation: true, max_length: 64 })), x = o.data, l = x.length / 384, v = new Float32Array(384), w = new Float32Array(d), s = new Float32Array(n);
    for (let a = 0; a < l; a++) for (let b = 0; b < 384; b++) v[b] += x[a * 384 + b]; let len = 0; for (const y of v) len += y * y; len = Math.sqrt(len);
    for (let a = 0; a < d; a++) { let y = 0; for (let b = 0; b < 384; b++) y += (v[b] / len - mu[b]) * P[a * 384 + b]; w[a] = y; }
    for (let r = 0; r < n; r++) { let y = 0; const z = r * d; for (let a = 0; a < d; a++) y += w[a] * vec[z + a]; s[r] = y; }
    const only = page == null ? -1 : h.pages.findIndex(([p]) => p === page), all = []; for (let r = 0; r < n; r++) if (page == null || of[r] === only) all.push(r);
    return all.sort((a, b) => s[b] - s[a]).slice(0, most).map(where);
  }, { where });
})().catch((e) => { near = null; able = false; throw e; }));

/* ---------- The search page ---------- */
// Any of the words, the best first (BM25). The rows are those of search-index.json
const loadText = () => text || (text = (async () => {
  const [{ words }, d] = await Promise.all([import(new URL("js/voice/ask-find.js" + VER, HERE)), file("search-index.json", "json")]), inv = new Map(), len = new Float32Array(d.s.length);
  d.s.forEach(([p, , h, sum, terms], k) => { const c = new Map(), put = (t, f) => words(t).forEach((w) => { c.set(w, (c.get(w) || 0) + f); }); put(h, 2); put(sum, 1); put(terms, 0.5); put(d.p[p].replace(/-/g, " "), 0.5); c.forEach((f, w) => { len[k] += f; let l = inv.get(w); if (!l) inv.set(w, l = []); l.push(k, f); }); });
  const usual = len.reduce((a, b) => a + b, 0) / len.length;
  return { say: (k) => { const [p, , h, sum] = d.s[k]; return `${d.p[p].replace(/-/g, " ")}: ${h}. ${sum}`; }, rank: (q, most) => {
    const s = new Float64Array(len.length), hit = []; new Set(words(q)).forEach((w) => { const l = inv.get(w); if (!l) return; const c = l.length / 2, rare = Math.log(1 + (len.length - c + 0.5) / (c + 0.5)); for (let j = 0; j < l.length; j += 2) { const k = l[j], f = l[j + 1]; if (!s[k]) hit.push(k); s[k] += rare * f * 2.2 / (f + 1.2 * (0.25 + 0.75 * len[k] / usual)); } });
    return hit.sort((a, b) => s[b] - s[a]).slice(0, most);
  } };
})().catch((e) => { text = null; throw e; }));
// Words and meaning choose 40 sections (24 when somebody waits for a spoken answer), the reader puts the best first: [[row, score]]
const search = async (q, most = 40) => {
  const [t, find] = await Promise.all([loadText(), loadNear()]), s = new Map(), add = (l) => l.forEach((k, n) => s.set(k, (s.get(k) || 0) + 1 / (20 + n)));
  add(t.rank(q, 60)); add((await find(q, 60)).map((x) => x[2])); const l = [...s].sort((a, b) => b[1] - a[1]).slice(0, most).map((x) => x[0]), fit = await read(l.map(() => q), l.map(t.say));
  return l.map((k, n) => [k, fit[n]]).sort((a, b) => b[1] - a[1]);
};

const loadSite = async (url) => {
  const [head, ...rows] = (await fetch(url).then((r) => (r.ok ? r.text() : Promise.reject(new Error("no site list"))))).split("\n"), of = [], inv = new Map();
  const names = head.split(",").map((x, k) => { const [s, n] = x.split(" "); for (let j = 0; j < +n; j++) of.push(k); return s; }), len = new Float32Array(of.length);
  rows.forEach((r) => { const [w, ...l] = r.split(" "); let p = -1; inv.set(w, l.map((x) => { const t = x.endsWith("!"); p += parseInt(x, 36); len[p] += t ? 3 : 1; return [p, t ? 3 : 1]; })); });
  site = { names, of, inv, len, usual: len.reduce((a, b) => a + b, 0) / of.length };
};
// The chapters with the best heading for these words (BM25)
const chapters = (ws, most) => {
  const { names, of, inv, len, usual } = site, s = new Float64Array(of.length), best = new Map();
  ws.forEach((w) => { const l = inv.get(w); if (!l) return; const rare = Math.log(1 + (of.length - l.length + 0.5) / (l.length + 0.5)); l.forEach(([k, f]) => { s[k] += rare * f * 2.2 / (f + 1.2 * (0.25 + 0.75 * len[k] / usual)); }); });
  s.forEach((v, k) => { if (v > (best.get(of[k]) || 0)) best.set(of[k], v); });
  return [...best].sort((a, b) => b[1] - a[1]).slice(0, most).map(([k]) => names[k]);
};
const work = async ({ id, start, url, ws, most, a, b, q, page, rows }) => {
  try {
    if (start) { await load(); return void loadNear().catch(() => {}); }
    if (rows) return postMessage({ id, out: rows === "words" ? (await loadText()).rank(q, 40) : await search(q) });
    if (q) { if (!able) { loadNear().catch(() => {}); return postMessage({ id, out: null }); }          // not here yet: a spoken answer doesn't wait for it
      const f = await near; return postMessage({ id, out: page ? await f(q, 5, page) : (await search(q, 24)).slice(0, 8).map(([k, fit]) => [...f.where(k), fit]) }); }
    if (ws) { if (!site) await loadSite(url); return postMessage({ id, out: chapters(ws, most) }); }
    postMessage({ id, out: await read(a, b) });
  } catch (e) { postMessage({ id, error: String((e && e.message) || e) }); }
};
let line = Promise.resolve();                         // one after the other; the site list doesn't wait for the model
onmessage = ({ data }) => { if (data.ws || data.rows === "words") work(data); else line = line.then(() => work(data)); };
