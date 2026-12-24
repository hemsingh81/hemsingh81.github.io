/* The small open model that understands questions: all-MiniLM-L6-v2 (Apache-2.0, 23 MB). It runs in this browser, on the processor,
   and gives every sentence as 384 numbers: near numbers mean nearly the same. Your words never leave the device because of it.
   The browser keeps the files, so they are downloaded once */
import { pipeline, env } from "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2";
env.allowLocalModels = false;
let run = null, all = null;
const work = async ({ id, load, stamp, file, text, pair }) => {
  try {
    if (load) {
      const get = {}; const e = await pipeline("feature-extraction", "Xenova/all-MiniLM-L6-v2", { dtype: "int8", device: "wasm", progress_callback: (p) => { if (p.status === "progress" && p.total) { get[p.file] = [p.loaded, p.total]; const v = Object.values(get); postMessage({ p: v.reduce((a, x) => a + x[0], 0) / Math.max(23e6, v.reduce((a, x) => a + x[1], 0)) }); } } });
      run = async (l) => (await e(l, { pooling: "mean", normalize: true })).tolist(); all = [];
      // The meanings of the book are worked out ahead (learning/tools/ask-vectors.mjs). Not there, or the book was changed: do it here, which takes longer
      const b = await fetch(file).then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
      if (b && b.byteLength === 4 + load.length * 384 && new DataView(b).getUint32(0) === stamp) for (let k = 0; k < load.length; k++) all.push(Float32Array.from(new Int8Array(b, 4 + k * 384, 384), (x) => x / 127));
      else for (let k = 0; k < load.length; k += 24) all.push(...await run(load.slice(k, k + 24)));
      return postMessage({ ready: true });
    }
    // How near is what you said (pair[0], in pieces) to each main point (pair[1])? The nearest piece counts
    if (pair) { const v = await run(pair.flat()), a = v.slice(0, pair[0].length), b = v.slice(pair[0].length); return postMessage({ id, near: b.map((x) => Math.max(...a.map((y) => x.reduce((s, z, k) => s + z * y[k], 0)))) }); }
    const [v] = await run([text]); postMessage({ id, near: all.map((x) => { let s = 0; for (let k = 0; k < v.length; k++) s += x[k] * v[k]; return s; }) });
  } catch (e) { postMessage({ id, error: String((e && e.message) || e) }); }
};
let line = Promise.resolve(); onmessage = ({ data }) => { line = line.then(() => work(data)); };
