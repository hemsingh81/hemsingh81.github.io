/* Voice control: the small language model. It finds the meaning of a sentence it has never seen, inside the browser:
   nothing is sent anywhere, and it needs no other program. One file of 2.3 MB, loaded once when the voice control is on.
   Word meanings: Potion base 2M by The Minish Lab (MIT licence), taught with the sentences in tools/voice-brain/teach.txt.
   How to teach it more: tools/voice-brain/train.py and the skill voice-commands */
let m = null;
export const ready = () => !!m;
export const setBrain = (buf) => {
  const n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), f = new Float32Array(buf, 4 + n, h.n + (h.d * 3 + 1) * h.h + (h.h + 1) * h.labels.length);
  let at = 0; const take = (k) => f.subarray(at, (at += k));
  const scale = take(h.n), a = take(h.d * 3 * h.h), a0 = take(h.h), b = take(h.h * h.labels.length), b0 = take(h.labels.length);
  m = { ...h, scale, a, a0, b, b0, vec: new Int8Array(buf, 4 + n + f.length * 4, h.n * h.d), ids: new Map(h.words.split(" ").map((w, i) => [w, i])) };
};
let loading = null;
export const loadBrain = () => loading || (loading = fetch(new URL("brain/brain.bin" + new URL(import.meta.url).search, import.meta.url)).then((r) => { if (!r.ok) throw new Error("no brain"); return r.arrayBuffer(); }).then(setBrain).catch(() => { loading = null; }));
export const norm = (s) => s.toLowerCase().replace(/[’']/g, "'").replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
// Words to pieces: the longest known piece first, as the model learned it
const pieces = (t) => (norm(t).match(/[a-z0-9]+|'/g) || []).flatMap((w) => {
  const out = []; let i = 0;
  while (i < w.length) { let j = w.length, id; while (j > i && (id = m.ids.get((i ? "##" : "") + w.slice(i, j))) == null) j--; if (j === i) return []; out.push(id); i = j; }
  return out;
});
// [{ label, p }, …], the best first
export const think = (text) => {
  if (!m) return null; const T = pieces(text).slice(0, 40); if (!T.length) return null;
  const { d, h, labels } = m, x = new Float32Array(d * 3), q = Math.sqrt(T.length); let last = null;
  T.forEach((id, k) => { const e = new Float32Array(d), s = m.scale[id], w = Math.min(1, k / 8); for (let i = 0; i < d; i++) { e[i] = m.vec[id * d + i] * s; x[i] += e[i] / q; if (last) x[d + i] += last[i] * e[i]; x[2 * d + i] += (e[i] * w) / q; } last = e; });
  const y = new Float32Array(h); for (let i = 0; i < h; i++) { let v = m.a0[i]; for (let j = 0; j < d * 3; j++) v += m.a[i * d * 3 + j] * x[j]; y[i] = 0.5 * v * (1 + Math.tanh(0.7978845608 * (v + 0.044715 * v * v * v))); }
  const z = labels.map((_, i) => { let v = m.b0[i]; for (let j = 0; j < h; j++) v += m.b[i * h + j] * y[j]; return v; }), top = Math.max(...z), ex = z.map((v) => Math.exp(v - top)), sum = ex.reduce((s, v) => s + v, 0);
  return labels.map((label, i) => ({ label, p: ex[i] / sum })).sort((a, b) => b.p - a.p);
};
// What to do for each meaning
const C = {
  "slower": ["speed", { by: -0.15 }], "faster": ["speed", { by: 0.15 }], "normal speed": ["speed", { to: 1 }], "louder": ["volume", { by: 1 }], "softer": ["volume", { by: -1 }],
  "scroll down": ["scroll", { by: 1 }], "scroll up": ["scroll", { by: -1 }], "top": ["scroll", { to: 0 }], "bottom": ["scroll", { to: 1 }], "auto on": ["auto", { on: true }], "auto off": ["auto", { on: false }],
  "page": ["page", { to: "", name: "home" }], "menu on": ["menu", { on: true }], "menu off": ["menu", { on: false }], "numbers on": ["numbers", { on: true }], "numbers off": ["numbers", { on: false }],
  "dark": ["theme", { dark: true }], "light": ["theme", { dark: false }], "focus on": ["focus", { on: true }], "focus off": ["focus", { on: false }], "explain picture": ["explain", { fig: true }],
  "student off": ["who", { who: "talk", on: false }], "student on": ["who", { who: "talk", on: true }], "keywords off": ["who", { who: "key", on: false }], "keywords on": ["who", { who: "key", on: true }],
  "voice": ["voice", { sort: "" }], "woman voice": ["voice", { sort: "f" }], "man voice": ["voice", { sort: "m" }], "skip -10": ["skip", { by: -10, again: true }],
};
export const command = (label) => { if (C[label]) return { do: C[label][0], ...C[label][1] }; const k = /^(part|block|lesson|chapter) (-?\d)$/.exec(label); return k ? { do: k[1], by: +k[2] } : { do: label }; };
