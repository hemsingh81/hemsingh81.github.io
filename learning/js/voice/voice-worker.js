/* Natural reading voice: runs the open Kokoro-82M speech model (Apache-2.0) inside the browser.
   The page text never leaves the device. The model is downloaded once and kept on disk.

   Only the full-size (fp32) model on WebGPU is used. The smaller ones (fp16, q8, q4f16) load fine on
   WebGPU but speak nonsense, and the q8 one on the processor is slower than speech. */
import { KokoroTTS } from "https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js";

const REPO = "onnx-community/Kokoro-82M-v1.0-ONNX";
const SIZE = 325532232;
const isModel = (r) => String((r && r.url) || r).endsWith("/onnx/model.onnx");
const webFetch = self.fetch.bind(self);
let tts = null;

/* The model is too big for the browser's own cache, so keep it in this site's private file storage.
   A download that was cut off carries on from where it stopped. */
const modelFile = async (url) => {
  const dir = await navigator.storage.getDirectory();
  const h = await dir.getFileHandle("kokoro-82m-fp32.onnx", { create: true });
  let at = (await h.getFile()).size;
  if (at !== SIZE) {
    const out = await h.createSyncAccessHandle();
    try {
      if (at > SIZE) at = 0;
      const res = await webFetch(url, at ? { headers: { Range: `bytes=${at}-` } } : {});
      if (!res.ok) throw new Error(`Download failed (${res.status})`);
      if (res.status !== 206) at = 0;
      out.truncate(at);
      const rd = res.body.getReader();
      for (let last = 0; ;) {
        const { done, value } = await rd.read();
        if (done) break;
        out.write(value, { at });
        at += value.length;
        if (at - last > 2e6) { last = at; postMessage({ type: "progress", p: at / SIZE }); }
      }
      out.flush();
    } finally { out.close(); }
    if (at !== SIZE) throw new Error("The download was cut off");
  }
  postMessage({ type: "progress", p: 1 });
  return new Response(await h.getFile(), { headers: { "content-length": String(SIZE) } });
};
self.fetch = (req, init) => (isModel(req) ? modelFile(String(req.url || req)) : webFetch(req, init));
const put = Cache.prototype.put;
Cache.prototype.put = function (req, res) { return isModel(req) ? Promise.resolve() : put.call(this, req, res); };

/* Tone. A voice is a table of numbers: 256 for each length of text. The first 128 make the sound of the voice, the
   last 128 make its melody and pace. Mixing in some of another voice's last half changes the tone, not the person. */
const VOICES = `https://huggingface.co/${REPO}/resolve/main/voices/`, tables = new Map();
let mix = null;
const table = async (v) => {
  const url = VOICES + v + ".bin", c = await caches.open("kokoro-voices").catch(() => null);
  let r = c && await c.match(url);
  if (!r) { r = await webFetch(url); if (!r.ok) throw new Error("no voice"); if (c) await put.call(c, url, r.clone()).catch(() => {}); }
  return new Float32Array(await r.arrayBuffer());
};
const withTone = (model) => (x) => {
  if (mix) {
    const d = x.style.data, row = Math.min(Math.max(x.input_ids.dims.at(-1) - 2, 0), 509) * 256;
    for (let k = 128; k < 256; k++) d[k] = d[k] * (1 - mix.w) + mix.t[row + k] * mix.w;
  }
  return model(x);
};

/* Hinglish: a sentence has Hindi words in their own script and English words. The Hindi words take their sounds from
   explain/hi/words.json (made by the hinglish skill); the English words are spoken the way Indians say them, by a Hindi voice of the same model. */
const NAGARI = /[\u0900-\u097F]+/, INDIAN = [
  [/ʔn/g, "ʈən"], [/[ɾʔ]/g, "ʈ"], [/tʃ/g, "c"], [/dʒ/g, "ɟ"], [/t/g, "ʈ"], [/(?<![\p{L}ʃ])d|d(?=[\p{L}ˈˌ])/gu, "ɖ"], [/θ/g, "tʰ"], [/ð/g, "d"], [/ɜːɹ?|ɚɹ?/g, "əɾ"], [/ɹ/g, "ɾ"], [/[vw]/g, "ʋ"],
  [/eɪ/g, "eː"], [/oʊ/g, "oː"], [/æ/g, "ɛː"], [/ɑːː?/g, "aː"], [/ᵻ/g, "ɪ"], [/ɐ/g, "ə"]];
const LONG_A = /^(answer|ask|task|class|glass|grass|pass|fast|last|past|cast|broadcast|forecast|after|staff|draft|craft|half|path|bath|branch|chance|advance|glance|dance|command|demand|example|sample|basket|master|plant|grant|can't|rather)|pass$/;
const SAID = { melapass: "mˌeːlaːpˈaːs", "meet-melapass": "mˈiːt mˌeːlaːpˈaːs", redis: "ɹˈɛdɪs", route: "ɹˈuːt", routes: "ɹˈuːts", router: "ɹˈaʊtɚ", mobile: "mˈoːbaːɪl", mobiles: "mˈoːbaːɪlz", apis: "ˌeːpˌiːˈaɪz", schedule: "ʃˈɛdjuːl", kafka: "kˈaːfkaː", azure: "ˈæzjʊɹ" };
let sounds = null; const known = new Map();
const english = async (t) => {                     // the sounds of English words: the library makes them on its way to the voice
  if (known.has(t)) return known.get(t);
  const own = tts.tokenizer; let got = "";
  tts.tokenizer = (p) => { got = p; throw new Error("enough"); };
  try { await tts.generate(t, { voice: "af_heart" }); } catch (e) { /* stopped on purpose */ } finally { tts.tokenizer = own; }
  // The model has American vowels. India says box, problem with the o that is written, and class, fast, answer with a long a
  const w = t.split(/\s+/), p = got.trim().split(/\s+/);
  if (w.length === p.length) got = p.map((x, k) => {
    const s = w[k].toLowerCase(); if (Object.hasOwn(SAID, s)) return SAID[s]; x = x.replace(/ɪɹ(?=[zd]?$)/, "ɪəɹ").replace(/ɛɹ(?=[zd]?$)/, "ɛːɹ"); if (/o/.test(s)) x = x.replace(/ɑː?(?!ː?ɹ)/g, "ɔ");
    if (LONG_A.test(s)) x = x.replace(/æ/, "aː"); if (/[^e]a$/.test(s)) x = x.replace(/ə$/, "aː"); if (/^(re|de|be|pre)[a-z]{4}/.test(s)) x = x.replace(/^(ˌ?[ɹdbp]+)ᵻ/, "$1ɪ");
    return /^(new|news|due|duty|student|tun|tub|tuesday|reduc|introduc|produc|duplicate)/.test(s) ? x.replace(/([ntdɾ])(ˈ?)uː/, "$1j$2uː") : x;
  }).join(" ");
  got = INDIAN.reduce((x, [a, b]) => x.replace(a, b), got).trim(); known.set(t, got); return got;
};
const hinglish = async (text) => {
  if (!sounds) sounds = await webFetch("../../explain/hi/words.json" + self.location.search).then((r) => r.json());
  const out = [];
  for (const part of text.replace(/।/g, ".").replace(/(\w)\.js\b/gi, "$1 J S").replace(/([A-Za-z])\.(?=[A-Za-z])/g, "$1 dot ").split(/([\u0900-\u097F]+|[A-Za-z0-9](?:[A-Za-z0-9'’ -]|\.(?=\d))*[A-Za-z0-9]|[A-Za-z0-9])/)) {
    if (NAGARI.test(part)) out.push((sounds[part] || [""])[0]); else out.push(/[A-Za-z0-9]/.test(part) ? await english(part) : part);
  }
  return out.join("").replace(/\s+/g, " ").trim();
};

const work = async (data) => {
  try {
    if (data.type === "load") {
      tts = await KokoroTTS.from_pretrained(REPO, { device: "webgpu", dtype: "fp32" });
      tts.model = withTone(tts.model);
      await tts.generate("Hello.", { voice: data.voice });   // the first run is slow; get it out of the way
      postMessage({ type: "ready" });
    } else {
      if (data.mix && !tables.has(data.mix[0])) tables.set(data.mix[0], await table(data.mix[0]).catch(() => null));     // offline: no tone, but still a voice
      const t = data.mix && tables.get(data.mix[0]);
      mix = t ? { t, w: data.mix[1] } : null;
      const how = { voice: data.voice, speed: 0.95 * (data.pace || 1) };   // a teacher's pace
      const { audio, sampling_rate: rate } = /^h/.test(data.voice) ? await tts.generate_from_ids(tts.tokenizer(await hinglish(data.text), { truncation: true }).input_ids, how) : await tts.generate(data.text, how);
      mix = null;
      postMessage({ type: "audio", id: data.id, gen: data.gen, audio, rate }, [audio.buffer]);
    }
  } catch (e) {
    mix = null;
    postMessage({ type: "error", stage: data.type, id: data.id, gen: data.gen, message: String((e && e.message) || e) });
  }
};
let line = Promise.resolve();                      // one at a time: two at once would mix up their tones
onmessage = ({ data }) => { line = line.then(() => work(data)); };
