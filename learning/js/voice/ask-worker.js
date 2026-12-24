/* Works beside the page, so nothing stands still while it thinks.
   1. The reader: ms-marco-MiniLM-L-6-v2 (Apache-2.0, 23 MB), a small open model that reads a question and an answer together and says
      how well they fit. It runs in this browser, on the processor. Your words never leave the device because of it.
      The browser keeps the files, so they are downloaded once.
   2. The list of all headings of the site (explain/ask/site.txt, tools/ask-site.mjs): which chapters speak about something? */
const LIB = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2", MODEL = "Xenova/ms-marco-MiniLM-L-6-v2";
let tok = null, model = null, site = null;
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
const work = async ({ id, start, url, ws, most, a, b }) => {
  try {
    if (start) return void await load();
    if (ws) { if (!site) await loadSite(url); return postMessage({ id, out: chapters(ws, most) }); }
    postMessage({ id, out: await read(a, b) });
  } catch (e) { postMessage({ id, error: String((e && e.message) || e) }); }
};
let line = Promise.resolve();                         // one after the other; the site list doesn't wait for the model
onmessage = ({ data }) => { if (data.ws) work(data); else line = line.then(() => work(data)); };
