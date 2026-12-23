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
      const { audio, sampling_rate: rate } = await tts.generate(data.text, { voice: data.voice, speed: 0.95 * (data.pace || 1) });   // a teacher's pace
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
