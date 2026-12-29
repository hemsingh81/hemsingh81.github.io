/* The player: speaks the page, a film or one explanation */
import { shared } from "lab/voice-state";
import { detail, V, cfg, save } from "lab/voice-settings";
import { speak } from "lab/speech-text";
import { letters } from "lab/letters";
import { TONES, cue, setTones } from "lab/tones";
import { nodesOf, explains, talks, TOPIC, oneOnly, recap, codeTalk, build, rangeOf } from "lab/page-script";
import { unlight, shade, light } from "lab/follow";
import { breaths, melody, ready as hasHindi, inHinglish, roman } from "lab/hinglish";
import { NATURAL, YOUNG, HINDI, SPOKEN_BY, SECOND, hindiDevice, hindiVoice, synth, deviceVoices, canNatural, phone, checked } from "lab/voices";
import { splits, soften } from "lab/sound";
import { ROLES, roleOf } from "lab/conversation";
import { LabStudy } from "lab/lesson-page";

/* ---------- 5. Playing ---------- */
export const player = document.createElement("section");  // filled in part 6
const audio = new Audio();
audio.preservesPitch = true;
audio.volume = 0.5; const canVol = audio.volume === 0.5;       // an iPhone only listens to its own volume keys
const full = () => cfg.vol ?? 1;
audio.volume = full();
export let items = [], pane = null, i = 0, state = "stop";   // stop | play | pause
let mode = "device", token = 0, gapT = 0;
let worker = null, ready = false, loading = false, gen = 0, busy = false;
const made = new Map();                          // group number -> { url, t: when each of its sentences starts }
shared.playing = () => state === "play"; shared.secs = (it) => size(it.say) / pace / cfg.speed;
const forget = () => { made.forEach((m) => URL.revokeObjectURL(m.url)); made.clear(); gen++; busy = false; };
// Sentences are spoken in groups of about a paragraph, so the voice flows from one to the next
// instead of starting again each time. The model sounds best at this length
let groups = [];
const size = (x, t = letters(x)) => t.length + 4 * (t.match(/\d/g) || []).length + 0.3 * (t.match(/[\u0900-\u097F]/g) || []).length;       // a number takes longer to say than to write
// Which voice says it: you choose one for the page and one for the explanations; people in stories get their own
const WOMEN = ["af_heart", "af_sarah", "bf_emma", "af_kore", "af_aoede", "bf_isabella", "af_bella"], MEN = ["am_michael", "am_fenrir", "bm_george", "am_puck", "bm_fable"];
const teachN = () => (cfg.teach === "same" ? cfg.voice : cfg.teach || (cfg.voice === "bf_emma" ? "af_heart" : "bf_emma"));
// The student: a young voice. Keywords: a voice that nobody else has here
const studentN = () => cfg.student || "young_boy", rawOf = (v) => (YOUNG[v] ? YOUNG[v][0] : v);
const keyN = () => (cfg.keyVoice === "same" ? teachN() : cfg.keyVoice || ["am_michael", "af_sarah", "bm_george", "af_heart"].find((v) => ![cfg.voice, teachN(), rawOf(studentN())].includes(v)));
const HE = /\b(daniel|rishi|aman|alex|arthur|fred|oliver|tom|male|guy|ryan|david|mark|george|james)\b/i;
// Hinglish: the explainer's voice is chosen in "Voices"; teacher and student take two of the others
const hindiN = () => (HINDI.some(([v]) => v === cfg.hindi) ? cfg.hindi : HINDI[0][0]), HI_UP = 1.2;
const hindiOf = (role) => ({ S: "hm_psi", T: "hm_omega" })[role] || hindiN();
const mainD = () => deviceVoices()[0];
const teachD = () => { const all = deviceVoices(), m = mainD(); return m && all.find((x) => x !== m && HE.test(x.name) !== HE.test(m.name)) || m; };
const unasked = () => canNatural && mode !== "natural";        // the download of the voices needs a yes first
const personOf = (who) => { const c = shared.cast[who] || (who.length % 2 ? "w" : "m") + who.charCodeAt(0) % 5; return [c[0], +c.slice(1) || 0]; };
// Two people on one page or in one film never share a voice. Everybody keeps the own voice if it's free, whoever
// speaks most comes first; the others take the next free one. key(k, n, j): the voice of try j, "" if there is none
const SPARE = { w: ["af_nova", "af_alloy", "af_sky"], m: ["bm_lewis", "am_onyx", "am_echo", "am_eric"] };
const seats = (key, taken = []) => {
  const said = {}, used = new Set(taken), at = {};
  items.forEach((it) => { if (it.who) said[it.who] = (said[it.who] || 0) + 1; });
  const all = Object.keys(said).sort((a, b) => said[b] - said[a]);
  const sit = (who, j) => { const v = key(...personOf(who), j); if (!v || used.has(v)) return false; used.add(v); at[who] = j; return true; };
  all.filter((who) => !sit(who, 0)).forEach((who) => { let j = 1; while (j < 40 && !sit(who, j)) j++; });
  return at;                                                    // nobody here: more people than voices, so the own voice
};
const natural = (k, n, j) => { const pool = (k === "w" ? WOMEN : MEN).filter((v) => v !== cfg.voice && v !== teachN() && (cfg.talk === false || v !== rawOf(studentN()))); return j ? [...pool, ...SPARE[k]][j - 1] : pool[n % pool.length]; };
// "Livelier": the plain and the calm sentences get more life, and everything is a little faster. Films keep their own way
const lively = () => cfg.live !== false && !movie, awake = (it) => lively() && !it.who && !it.demo && (!it.tone || /[cw]/.test(it.tone)) && TONES.l;
const dress = () => { const at = seats(natural, items.map((it) => !it.who && (it.voice || (it.role === "K" && keyN()))).filter(Boolean)); items.forEach((it) => {
  const up = awake(it), t = up || (cfg.tone !== false && TONES[it.tone]), f = up ? 0.7 : it.force, who = cfg.people !== false && it.who;
  if (who) it.nv = natural(...personOf(who), at[who] || 0);
  else it.nv = it.voice || { S: studentN, E: teachN, K: keyN, T: () => cfg.voice }[roleOf(it)]();
  const role = roleOf(it); if (it.lang === "hi") it.nv = hindiOf(role);
  it.up = it.lang === "hi" && role === "S" ? HI_UP : 1; if (YOUNG[it.nv]) [it.nv, it.up] = YOUNG[it.nv];
  const hi = it.lang === "hi", mix = hi ? it.nv === "alisha" && melody(it) : t && (/^.m/.test(it.nv) ? t.m : t.f);
  it.mix = mix && mix[0] !== it.nv ? [mix[0], mix[1] * (hi ? 1 : f)] : null; it.pace = (t ? 1 + (t.pace - 1) * f : 1) * (hi ? 1.2 : it.film ? 0.96 : lively() ? 1.05 : 1);
  it.vk = `${it.nv}|${it.up}` + (hi ? "" : `|${it.mix || ""}|${it.pace}`);
}); };
// The same for the voices of this device: they can change their pitch and pace
const deviceFor = (it) => {
  const all = deviceVoices(), t = cfg.tone !== false && TONES[it.tone], f = it.force || 0; const role = roleOf(it);
  let v = role === "E" ? teachD() : mainD(), pitch = it.pitch || 1;
  if (role === "S") { v = all.find((x) => x !== mainD() && x !== teachD()) || mainD(); pitch = 1.32; }
  if (it.lang === "hi") { v = hindiDevice(); pitch = role === "S" ? 1.3 : role === "T" ? 0.92 : 1; }
  if (role === "K") { v = all.find((x) => x !== mainD() && x !== teachD()) || teachD(); pitch = 0.9; }
  if (it.like) v = all.find((x) => it.like.test(x.name)) || v;
  else if (cfg.people !== false && it.who) {
    const PITCH = [1, 1.14, 0.88, 1.06, 0.94], pools = {};
    const from = (k) => { if (!pools[k]) { const pool = all.filter((x) => HE.test(x.name) === (k === "m")), rest = pool.filter((x) => x !== mainD()); pools[k] = rest.length ? rest : pool.length ? pool : all; } return pools[k]; };
    const pick = (k, n, j) => { const L = from(k).length, more = j - 5 * L; return more < 0 ? [from(k)[(n + j) % L], PITCH[(n + j + Math.floor(j / 5)) % 5]] : [from(k)[n % L], [1.22, 0.8, 1.3, 0.74][more % 4]]; };      // many people, few voices: a wider range
    const at = seats((k, n, j) => { const [x, p] = pick(k, n, j); return x ? x.voiceURI + p : ""; });
    [v, pitch] = pick(...personOf(it.who), at[it.who] || 0);
  }
  return { v, pitch: pitch * (t ? 1 + (t.pitch - 1) * f : 1), rate: (t ? 1 + (t.rate - 1) * f : 1) * (lively() ? 1.05 : 1) };
};
const regroup = () => {
  dress();
  groups = [];
  items.forEach((it, k) => {
    const g = groups[groups.length - 1], p = items[k - 1], n = size(it.say) + 1;
    // A long sentence that was cut in parts stays together when it can
    const most = p && !it.top && !/[.!?:]["”')]*$/.test(p.say) ? 400 : 270;
    // Hinglish changes its melody only after some text: the Hindi voices sound flat in short pieces
    if (!g || (it.lang === "hi" && g.len > 110 && String(it.mix) !== String(items[g.a].mix)) || it.brk || it.wait || it.vk !== p.vk || it.solo || p.solo || g.len + n > most || (it.top && g.len > 140)) groups.push({ a: k, b: k, len: n });
    else { g.b = k; g.len += n; }
    it.g = groups.length - 1;
  });
  clock();
};
// How long it takes. Nobody can know before it is spoken, so it's worked out from the length of the text and the
// voice's own pace (characters a second), which is measured while it speaks. All times here are for speed 1
let at = [0], parts = [], spokenAt = 0, heardC = 0, heardT = 0, pace = 14;
const clock = () => {
  const c = cfg.pace && cfg.pace[mode]; pace = c > 6 && c < 30 ? c : 14;
  at = [0]; items.forEach((it, k) => at.push(at[k] + size(it.say) / pace + (it.gap || 0) + (it.wait || 0)));
  parts = [];
  items.forEach((it, k) => { const h = it.part || it.el.closest("h2"); if (h && (!parts.length || parts[parts.length - 1].h !== h)) parts.push({ k, h, name: (it.part || h.textContent).trim().replace(/^\d+ · /, "") }); });
};
const learn = (chars, secs) => {
  heardC += chars; heardT += secs;
  if (heardT < 20) return;
  const was = pace, now = heardC / heardT; heardC /= 2; heardT /= 2;
  cfg.pace = { ...cfg.pace, [mode]: +(cfg.pace && cfg.pace[mode] ? (was + now) / 2 : now).toFixed(2) }; save();
  if (Math.abs(cfg.pace[mode] / was - 1) > 0.03) { clock(); marks(); }
};
const pos = () => {
  if (!items.length || state === "stop") return 0;
  const m = mode === "natural" && here(), x = early ? 0 : m ? (audio.src === m.url ? audio.currentTime - (m.t[i - groups[items[i].g].a] || 0) : 0) : state === "play" && spokenAt ? (performance.now() - spokenAt) / 1000 * cfg.speed : 0;
  return at[i] + Math.max(0, Math.min(at[i + 1] - at[i], x));
};
const itemAt = (s) => { let a = 0, b = items.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (at[m] <= s + 0.01) a = m; else b = m - 1; } return a; };
const partAt = (k) => { let n = -1; parts.forEach((q, j) => { if (q.k <= k) n = j; }); return n; };
const here = () => (items[i] ? made.get(items[i].g) : null);
const wav = (pcm, rate, its) => {
  // Trim the model's own silence, then add the pause a person would make. A fifth of a second stays
  // before the first word: speakers and headphones swallow a sound that starts at once
  let a = 0, b = pcm.length;
  while (a < b && Math.abs(pcm[a]) < 0.008) a++;
  while (b > a && Math.abs(pcm[b - 1]) < 0.008) b--;
  a = Math.max(0, a - rate * 0.2 | 0); b = Math.min(pcm.length, b + rate * 0.08 | 0);
  const x = its[0].film ? soften(pcm.subarray(a, b), rate) : pcm.subarray(a, b), places = (l) => (l.length > 1 ? splits(x, rate, l.map((it) => letters(it.say))) : []); let sub = its.flatMap(breaths), cuts = places(sub);
  if (sub.length > its.length && cuts.some(([p, q]) => p === q)) { sub = its; cuts = places(sub); }        // a breath was not found: only the ends of the sentences
  // Pieces of sound, each followed by some silence
  const parts = [], t = [0]; let from = 0, len = 0;
  cuts.forEach(([p, q], k) => {
    const mid = (p + q) >> 1, more = q > p ? Math.max(0, sub[k].gap * rate - (q - p)) | 0 : 0;
    parts.push([from, mid, more]); len += mid - from + more; from = mid;
    if (!sub[k].in) t.push(Math.max(0, (len + q - mid) / rate - 0.12));
  });
  const tail = Math.max(0.05, its[its.length - 1].gap - 0.17) * rate | 0;
  parts.push([from, x.length, tail]); len += x.length - from + tail;
  const buf = new ArrayBuffer(44 + len * 2), v = new DataView(buf);
  const str = (o, s) => [...s].forEach((c, k) => v.setUint8(o + k, c.charCodeAt(0)));
  str(0, "RIFF"); v.setUint32(4, 36 + len * 2, true); str(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, len * 2, true);
  let o = 44;
  parts.forEach(([p, q, more]) => { for (let k = p; k < q; k++, o += 2) v.setInt16(o, Math.max(-1, Math.min(1, x[k])) * 32767, true); o += more * 2; });
  if (x.length > rate * 0.5) learn(its.reduce((n, it) => n + size(it.say), 0), len / rate - its.reduce((n, it) => n + it.gap, 0));
  return { url: URL.createObjectURL(new Blob([buf], { type: "audio/wav" })), t };
};
// Keep the next few sentences ready, so there is no wait between them
const pump = () => {
  if (!ready || busy || mode !== "natural") return;
  const g = items[i].g;
  for (const [k, m] of made) if (k < g - 3 || k > g + 10) { URL.revokeObjectURL(m.url); made.delete(k); }
  for (let k = g; k < Math.min(groups.length, g + 7); k++) if (!made.has(k)) {
    busy = true; worker.postMessage({ type: "say", id: k, gen, text: items.slice(groups[k].a, groups[k].b + 1).map((it) => letters(it.say)).join(" "), voice: SPOKEN_BY[items[groups[k].a].nv] || items[groups[k].a].nv, mix: items[groups[k].a].mix, pace: items[groups[k].a].pace / items[groups[k].a].up }); return;
  }
};
const startWorker = () => {
  if (worker) return;
  loading = true; prog = 0;
  worker = new Worker(`js/voice/voice-worker.js?v=${V}`, { type: "module" });
  const fail = (msg) => {
    worker.terminate(); worker = null; ready = loading = false; forget();
    pause(); note = `${msg}. Press play to try again.`; draw();
  };
  worker.onerror = () => fail("The natural voice could not start");
  worker.onmessage = ({ data: d }) => {
    if (d.type === "progress") { if (!ready) prog = d.p; else { note = d.p < 1 ? `Downloading ${HINDI.find(([v]) => v === hindiN())[1]}… ${Math.round(d.p * 100)}%` : ""; if (d.p === 1) { cfg.gotSecond = true; save(); fillVoices(); } } draw(); }
    else if (d.type === "ready") { ready = true; loading = false; cfg.got = true; save(); note = ""; pump(); draw(); }
    else if (d.type === "error" && d.stage === "load") fail(d.message);
    else if (d.gen === gen) {
      busy = false;
      // One paragraph that fails is skipped, not the whole page
      const its = items.slice(groups[d.id].a, groups[d.id].b + 1);
      made.set(d.id, d.type === "audio" ? wav(d.audio, Math.round(d.rate * its[0].up), its) : wav(new Float32Array(1), 24000, its.slice(0, 1)));
      if (d.id === items[i].g && state === "play" && !early) sound();
      pump();
    }
  };
  worker.postMessage({ type: "load", voice: cfg.voice });
};
let prog = 0, note = "";

// An inaudible signal keeps the speaker or headphones awake between sentences.
// Returns how long to wait (ms) before the first word, when they were asleep
let ctx = null;
const wake = () => {
  if (phone || !window.AudioContext) return 0;
  if (!ctx) { ctx = new AudioContext(); const c = ctx.createConstantSource(); c.offset.value = 1e-5; c.connect(ctx.destination); c.start(); }
  else if (ctx.state === "running") return 0;
  ctx.resume().catch(() => {});
  return 450;
};
const sleep = () => { if (ctx) ctx.suspend().catch(() => {}); };
let early = false, cutAt = 0;                    // early: still in the wait before a sentence. cutAt: when the device voice was last cut off
const quiet = () => {
  token++; early = false; clearTimeout(gapT); audio.pause();
  if (synth && (synth.speaking || synth.pending)) { synth.cancel(); cutAt = performance.now(); }
};
const next = () => {
  if (items[i] && items[i].ask) { pause(); note = "Your turn: choose A, B or C"; draw(); return movie.ask(); }     // a film waits for your answer
  // "Keep me awake" (awake.js): a short question between two sentences, then the lesson goes on
  const c = items[i] && items[i].chk; if (c && i + 1 < items.length && !solo && !movie && !after && shared.due(c)) { i++; pause(); return shared.ask(c, items[i].el); }
  if (i + 1 < items.length) return go(i + 1);
  if (after) { const f = after.end; home(!!f); if (f) f(); return; }
  const m = movie; stop(); note = m ? "The end" : items[i] && items[i].demo ? (items.length > 1 ? "Those were the voices" : "That was the voice") : solo ? (items[i] && items[i].part ? "That was the recap." : "That was the explanation.") : pane && pane.matches(".prac-pane") ? "That is all of it." : "End of the chapter.";
  if (!m && !solo && pane && LabStudy.ended(pane)) note = "Your turn: answer aloud, then finish the lesson";
  draw(); if (m) m.end(); };
const sound = (resume) => {
  const m = here();
  if (!m) return draw();
  if (audio.src !== m.url) audio.src = m.url;
  if (!resume) audio.currentTime = m.t[i - groups[items[i].g].a] || 0;
  audio.playbackRate = cfg.speed;
  audio.play().catch((e) => { if (e.name === "NotAllowedError") pause(); });
  draw();
};
// Move the highlight along with the voice
setInterval(() => {
  const m = state === "play" && mode === "natural" && !audio.paused && here();
  if (!m || audio.src !== m.url) return;
  const g = groups[items[i].g]; let k = i;
  while (k < g.b && m.t[k + 1 - g.a] != null && audio.currentTime >= m.t[k + 1 - g.a]) k++;
  if (k !== i) { i = k; light(items[i]); draw(); pump(); }
}, 80);
audio.addEventListener("ended", () => {
  const m = here();
  if (state !== "play" || mode !== "natural" || !m || audio.src !== m.url) return;
  i = groups[items[i].g].b; next();
});
let utter = null, dud = 0;                       // utter is kept, or Chrome may drop it before it ends
const go = (k) => {
  if (unasked()) { wanted = true; return draw(); }
  quiet(); spokenAt = 0;
  i = Math.max(0, Math.min(items.length - 1, k)); state = "play";
  const it = items[i], my = token;
  const begin = () => {
    if (my !== token) return;
    early = false;
    if (mode === "natural") { sound(); pump(); return; }
    utter = new SpeechSynthesisUtterance(letters(it.say, "A"));
    const { v, pitch, rate } = deviceFor(it);
    utter.pitch = pitch; utter.volume = full();
    if (v) { utter.voice = v; utter.lang = v.lang; }
    utter.rate = v && /^Google/.test(v.name) ? Math.min(2, cfg.speed * rate) : cfg.speed * rate;       // Google's voices say nothing above 2
    const t0 = spokenAt = performance.now();
    utter.onend = utter.onerror = (e) => {
      if (my !== token) return;
      // "Finished" at once means nothing was spoken: stop, don't race through the page
      const took = (performance.now() - t0) / 1000;
      dud = took < 0.08 ? dud + 1 : 0;
      if (e.type === "end" && took > 1) learn(size(it.say), took * cfg.speed);
      if (dud > 1) { dud = 0; pause(); note = "The sound isn't working in this browser."; return draw(); }
      if (e.type === "error" && e.error === "not-allowed") return pause();
      gapT = setTimeout(() => { if (my === token) next(); }, it.gap * 1000 / cfg.speed);
    };
    synth.speak(utter);
  };
  light(it); draw(); if (it.snd && !solo) shared.sound(it.snd);
  // A device voice loses its first word when it starts right after being cut off
  const ms = Math.max(wake(), mode === "device" && performance.now() - cutAt < 200 ? 200 : 0) + (it.wait || 0) * 1000 / cfg.speed;
  if (!ms) return begin();
  early = true; if (mode === "natural") pump();
  gapT = setTimeout(begin, ms);
};
const pause = () => { if (state !== "play") return; state = "pause"; quiet(); sleep(); draw(); };
const stop = () => { cut(); quiet(); sleep(); state = "stop"; unlight(); shade(null); if (shared.stageAt) shared.stageAt(null); if (shared.actAt) shared.actAt(null); if (shared.codeAt) shared.codeAt(null); note = ""; draw(); };
const shotOf = (it) => it.el.closest(".scr-one");           // a real screen: only the one that is shown has a height
const onScreen = () => {
  if (detail.scrollTop < 150) return 0;
  const top = detail.getBoundingClientRect().top + 70;
  let k = items.findIndex((it) => { if (it.ex && !it.fig && !shotOf(it)) return false; const b = rangeOf(it).getBoundingClientRect(); return b.height && b.bottom > top + 10; });
  while (k > 0 && items[k - 1].see && !items[k - 1].fig && !shotOf(items[k - 1])) k--;     // the first row of a table: start with the words before it
  return k < 0 ? 0 : k;
};
// The item where a selection starts; a sentence picked in the middle is split there. -1: not a part that is read
let startAt = null;
const seek = (sel) => {
  const at = [sel.startContainer, sel.startOffset], shot = items.filter((it) => shotOf(it) && it.el.contains(at[0]));
  if (shot.length) { const el = shot[shot.length - 1].el; return items.findIndex((it) => it.el === el); }
  const k = items.findIndex((it) => { if (it.ex) return false; const r = rangeOf(it); return r.comparePoint(...at) <= 0 && !(r.endContainer === at[0] && r.endOffset === at[1]); });
  const it = items[k];
  if (!it || it.s == null) return k;
  const nodes = nodesOf(it.el), n = nodes.indexOf(at[0]);
  if (n < 0) return k;
  const text = nodes.map((x) => x.data).join("");
  let off = nodes.slice(0, n).reduce((a, x) => a + x.data.length, at[1]);
  while (off > it.s && /\S/.test(text[off - 1])) off--;           // back to the start of the word
  if (off >= it.e) return k;
  const a = speak(text.slice(it.s, off)), b = speak(text.slice(off, it.e)), real = /[\p{L}\p{N}]/u;
  if (off <= it.s || !real.test(a) || !real.test(b)) return k;
  items.splice(k, 1, { ...it, e: off, say: a, gap: 0.15 }, { ...it, s: off, say: /[.!?:]["”')]*$/.test(b) ? b : b + "." });
  items[k + 1].brk = true;
  forget(); regroup();
  return k + 1;
};
// solo: only one explanation is played, started from the bulb beside a heading
export let solo = false, startEx = null, movie = null, startFilm = null, fresh = false, wanted = false;   // fresh: made when the page opened, not played yet
const load = (p) => {
  if (movie) { const m = movie; movie = null; m.closed(); }
  cut(); quiet(); forget(); shade(null); shared.moved = null; pane = p; solo = fresh = false; after = null; state = "stop"; i = 0;
  items = build(p).filter((x) => (x.kw ? cfg.key !== false : x.st || (cfg.ex !== false ? !x.plain : !x.ex))); if (shared.mark) shared.mark(items); if (shared.stageMark) shared.stageMark(items, (it) => rangeOf(it).toString()); regroup();
};
// Explanations were switched on or off (or have just arrived): keep the place
const sync = () => {
  if (!pane || state === "stop") return greet();
  if (solo) return draw();
  const was = state, cur = items.slice(i).find((x) => !x.ex) || items[items.length - 1];
  load(pane);
  if (!cur) return draw();
  i = items.findIndex((x) => !x.ex && x.el === cur.el && (cur.s == null || x.e > cur.s));
  if (i < 0) i = Math.max(0, items.findIndex((x) => x.el === cur.el || cur.el.compareDocumentPosition(x.el) & 4));
  if (was === "play") go(i); else { state = "pause"; draw(); }
};
shared.sync = () => sync();
// The player is there from the start, with the length of the chapter; one press starts it
const held = {
  get: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set: (k, v) => { try { if (v) localStorage.setItem(k, JSON.stringify(v)); else localStorage.removeItem(k); } catch (e) { /* private mode */ } },
};
const partNow = () => LabStudy.partNow();                    // the open lesson
const slugNow = () => location.hash.slice(1).split("/")[0];
const keepPlace = () => {
  if (movie) return held.set("lab-film", i > 1 && i < items.length - 1 ? { id: movie.id, k: i } : null);
  if (!pane || solo || fresh || !pane.isConnected || !pane.querySelector(".listen-btn")) return;
  if (state !== "stop") { let k = i; while (k > 0 && items[k].say.length < 25) k--; held.set("lab-voice", { s: slugNow(), p: partNow(), say: items[k].say, i: k }); }
  else if ((held.get("lab-voice") || {}).s === slugNow()) held.set("lab-voice", null);
};
// Another tab, another app or a locked phone: the voice and the film stop, and the place is kept
const away = () => { if (state === "play") { pause(); note = "Paused while you were away. Press play to go on"; draw(); } keepPlace(); };
const greet = () => {
  const p = detail.querySelector(".pane");
  if (state !== "stop" || movie || startFilm || !p || !p.querySelector(".prose > :not(.note-loading)")) return draw();
  load(p); fresh = true;
  // Stopped in the middle last time, also before a reload: the player waits at that sentence
  const h = held.get("lab-voice"), at0 = h && h.s === slugNow() && h.p === partNow() ? items.reduce((a, x, k) => (x.say === h.say && (a < 0 || Math.abs(k - h.i) < Math.abs(a - h.i)) ? k : a), -1) : -1;
  if (at0 > 0) { i = at0; state = "pause"; fresh = false; note = "Press play to go on where you stopped"; }
  if (box.hidden && !cfg.shut && p.querySelector(".listen-btn")) { box.hidden = false; fillVoices(); }
  draw(); if (!box.hidden) place(cfg.x, cfg.y);
};
const play = () => {
  const p = detail.querySelector(".pane");
  if (!p || !p.querySelector(".prose > :not(.note-loading)")) return;
  note = "";
  if (startFilm) {
    const m = startFilm; startFilm = null; load(p); solo = true; movie = m;
    items = m.steps.map((s, k) => { const c = m.cast[s.by] || {}, by = (c.name || "").replace(/^Dr /, "").split(/[^A-Za-z]/)[0].toLowerCase(); return { el: p, step: k, say: s.say, gap: s.gap, ask: s.ask, part: s.part, tone: s.tone || (s.by ? cue(s.say) : "w"), force: 0.5, film: true, who: shared.cast[by] ? by : null, voice: c.voice, like: shared.cast[by] ? null : c.like, pitch: c.pitch, brk: true, top: true }; });      // people sound as in the chapters; the storyteller is always warm
    regroup();
  }
  if (movie && !startAt && !startEx) {
    if (mode === "natural" && !worker) startWorker();
    if (state !== "pause") { const k = movie.from || 0; movie.from = 0; return go(k < items.length ? k : 0); }
    if (items[i].ask) return go(i);
  }
  if (startEx) {
    const h = startEx, again = h.matches(".recap-box") ? recap(p) : h.walk ? codeTalk(h) : null, text = !again && oneOnly(p, h, "Let me explain this one."); startEx = null;
    if (again) { load(p); solo = true; items = again; regroup(); }
    else if (text.length) { load(p); solo = true; items = text; setTones(p, items); regroup(); }
    if (mode === "natural" && !worker) startWorker();
    return again || text.length ? go(0) : draw();
  }
  if (p !== pane || fresh || (solo && (state === "stop" || startAt))) load(p);
  if (!items.length) return;
  if (mode === "natural" && !worker) startWorker();
  follow();
  if (startAt) {
    quiet();
    const k = seek(startAt); startAt = null;
    if (k < 0) { stop(); note = "That part is not read aloud."; return draw(); }
    return go(k);
  }
  if (state === "pause") {
    if (mode === "natural" && here() && audio.src === here().url && !audio.ended) {
      // Go back half a second, so the word you paused on is heard again
      state = "play"; light(items[i]); pump(); draw();
      const my = token; audio.currentTime = Math.max(0, audio.currentTime - 0.5);
      gapT = setTimeout(() => { if (my === token) sound(true); }, wake());
    } else go(i);
  } else go(onScreen());
};
// Going somewhere else keeps a paused player paused
// The page goes with the voice again. Not when you just asked to see another place (look)
const follow = () => { if (Date.now() > (shared.look || 0)) shared.hold = 0; shared.moved = null; };
const jump = (k) => { if (!items.length) return; follow(); note = ""; const was = state; if (mode === "natural" && !worker) startWorker(); go(k); if (was === "pause") pause(); };
const skip = (secs) => { if (state === "stop") return; const k = itemAt(pos() + secs * cfg.speed); jump(secs > 0 ? Math.max(i + 1, k) : k); };
const part = (d) => {
  if (state === "stop" || !parts.length) return;
  const n = partAt(i);
  // Like on a music player: "previous" first goes back to the start of this part
  if (d < 0) jump(n < 0 ? 0 : pos() - at[parts[n].k] > 4 * cfg.speed ? parts[n].k : n ? parts[n - 1].k : 0);
  else if (parts[n + 1]) jump(parts[n + 1].k);
};

// For the voice control (listen.js). An answer in between: it is spoken, then the lesson goes on where it was.
// make(p) gives what to say; on: the lesson was playing; end: what to do after it (then the lesson waits). False when it can't be spoken here
let after = null;
// Closed, or another lesson, before the answer was spoken to its end: tell the one who waits for it
const cut = () => { const f = after && after.end; if (f) { after.end = null; f(true); } };
export const aside = (make, on, end) => {
  const p = detail.querySelector(".pane"); if (movie || unasked() || !p || !p.querySelector(".prose > :not(.note-loading)")) return false;
  const was = after || { p, i, say: items[i] && items[i].say, live: pane === p && !solo && !fresh && state !== "stop", on, left: left(), at: items.length ? sentence() : null }, list = make(p); if (!list.length) return false;
  load(p); after = { ...was, end }; solo = true; items = list; setTones(p, items); regroup();
  if (mode === "natural" && !worker) startWorker();
  note = ""; go(0); return true;
};
export const home = (still) => {
  const a = after; after = null; if (!a) return;
  if (!a.live || !a.p.isConnected) { stop(); return greet(); }
  load(a.p); i = items.reduce((b, x, k) => (x.say === a.say && (b < 0 || Math.abs(k - a.i) < Math.abs(b - a.i)) ? k : b), -1); if (i < 0) i = Math.min(a.i, items.length - 1);
  if (a.on && !still) go(i); else { state = "pause"; draw(); }
};
// The topic after (1) or before (-1) this one, or this one again (0). Gives its name, or null when there is none
export const topic = (d) => {
  const n = partAt(i) + d; if (state === "stop" || !parts.length || n >= parts.length) return null;
  jump(n < 0 ? 0 : parts[n].k); return n < 0 ? "the start" : parts[n].name;
};
// The small part that is read: a sub-heading with what comes after it, a paragraph, a list or a table. d as above. Gives its first words
export const block = (d) => {
  if (state === "stop" || !items.length || !pane) return null;
  const box = pane.querySelector(".prose") || pane, from = []; let last = null, head = false;
  items.forEach((it, k) => {
    if (it.ex || it.kw || !it.el || !box.contains(it.el)) return;
    let b = it.el; while (b.parentElement && b.parentElement !== box && !/^(SECTION|ARTICLE)$/.test(b.parentElement.tagName)) b = b.parentElement;
    if (b === last) return; const h = /^H[2-6]$/.test(b.tagName); if (!(head && !h)) from.push(k); head = h; last = b;
  });
  let n = -1; from.forEach((k, j) => { if (k <= i) n = j; }); n += d;
  if (n >= from.length) return null; const k = n < 0 ? 0 : from[n]; jump(k); return items[k] ? items[k].say : null;
};
// Back to a sentence that was read before
export const goTo = (say, k) => { const n = items.reduce((b, x, j) => (x.say === say && (b < 0 || Math.abs(j - k) < Math.abs(b - k)) ? j : b), -1); if (n >= 0 && state !== "stop") jump(n); return n >= 0; };
// Louder and softer, 0 to 1 (setVol is in part 6)
export const volume = (v) => { if (v != null) setVol(v, true); return canVol ? full() : null; };
export const left = () => (after ? after.left : (total() - pos()) / cfg.speed);
// The sentence of the page that is read, or was read last
export const sentence = () => {
  if (after) return after.at;
  const page = (x) => x && !x.ex && !x.kw; let k = i;
  while (k > 0 && !page(items[k])) k--;
  if (!page(items[k])) k = items.findIndex(page);
  return items[k] ? rangeOf(items[k]) : null;
};

/* ---------- 6. The floating player ---------- */
const S = (d) => `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${d}</svg>`;
const TEN = (tip, right) => `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${right ? "M19.3 9A8 8 0 1 0 20 12.8" : "M4.7 9A8 8 0 1 1 4 12.8"}"/><path d="${tip}"/><text x="12" y="15.6" text-anchor="middle" font-size="7.6" font-weight="700" fill="currentColor" stroke="none">10</text></svg>`;
const ICO = { play: S('<path d="M7 4.5v15l13-7.5z"/>'), pause: S('<path d="M6 4.5h4.2v15H6zM13.8 4.5H18v15h-4.2z"/>'), prev: S('<path d="M6 5h2.4v14H6zM19 5v14L9.5 12z"/>'), nxt: S('<path d="M15.6 5H18v14h-2.4zM5 5l9.5 7L5 19z"/>'), back: TEN("M4.2 4.6v4.6h4.6"), fwd: TEN("M19.8 4.6v4.6h-4.6", true), set: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.6"/><circle cx="8" cy="17" r="2.6"/></svg>` };
// The settings: a switch with a picture, a name and what it does ("p": what the player does, "c": how it sounds), and the voice of a helper
const SW = (p, icon, name, small = "", kind = "p") => `<button type="button" data-${kind}="${p}" class="pl-sw"><span aria-hidden="true">${icon}</span><span><b>${name}</b><small>${small}</small></span><i aria-hidden="true"></i></button>`;
const VOICE = (k, c, who, first = "") => `<div class="pl-v">${first}<select id="pl-v-${k}" data-c="${c}" aria-label="Voice: ${who}"></select><button type="button" data-c="hear" data-r="${k}" aria-label="Hear this voice: ${who}" title="Hear this voice">▶</button></div>`;
const LANG = (l, name) => `<button type="button" data-p="${l}" class="pl-tick">${name}</button>`;
const LOUD = (v) => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/>${!v ? '<path d="M16 9.5l5 5M21 9.5l-5 5"/>' : `<path d="M15.5 9.2a4 4 0 0 1 0 5.6"/>${v > 0.5 ? '<path d="M18.3 6.6a7.6 7.6 0 0 1 0 10.8"/>' : ""}`}</svg>`;
const box = player;
box.className = "player"; box.hidden = true; box.setAttribute("aria-label", "Listen to this chapter");
box.innerHTML = `
  <header title="Drag to move"><i class="pl-grip" aria-hidden="true"></i><span class="pl-info"><span class="pl-who" hidden>${Object.entries(ROLES).map(([k, n]) => `<b data-r="${k}">${n}</b>`).join("")}</span><span class="pl-msg" role="status"></span><span class="pl-awake" hidden></span></span><button type="button" data-p="close" aria-label="Close the player" title="Close">✕</button></header>
  <div class="pl-seek"><span class="pl-now" title="Time done">0:00</span><span class="pl-line"><i class="pl-marks" aria-hidden="true"></i><input type="range" min="0" max="1" value="0" step="1" aria-label="Place in this chapter"></span><button type="button" data-p="left" class="pl-left"></button></div>
  <div class="pl-get" hidden><p><b>The voices sound like real people.</b> They are a free, one-time download of 326 MB and stay on this computer.</p>
    <div><button type="button" data-p="get" class="pl-pri">Get the voices</button><button type="button" data-p="later">Not now</button></div></div>
  <div class="pl-main"><div class="pl-btns" role="group" aria-label="Play">
    <button type="button" data-p="prev" aria-label="Previous part" title="Previous part">${ICO.prev}</button>
    <button type="button" data-p="back" aria-label="Back 10 seconds" title="Back 10 seconds">${ICO.back}</button>
    <button type="button" data-p="play" class="pl-pri"></button>
    <button type="button" data-p="fwd" aria-label="Forward 10 seconds" title="Forward 10 seconds">${ICO.fwd}</button>
    <button type="button" data-p="next" aria-label="Next part" title="Next part">${ICO.nxt}</button></div>
    <div class="pl-tools"><button type="button" data-p="speed" aria-expanded="false" aria-controls="pl-speed" title="Reading speed">1×</button><button type="button" data-p="vol" aria-expanded="false" aria-controls="pl-vol" title="Volume"></button><button type="button" data-p="more" aria-expanded="false" aria-controls="pl-more" aria-label="Settings" title="Settings: helpers, language and voice">${ICO.set}</button></div></div>
  <div class="pl-more" id="pl-more" role="group" aria-label="Settings of the player" hidden>
    <p class="pl-top"><b>Settings</b><button type="button" data-c="close" aria-label="Close the settings" title="Close">✕</button></p>
    <div class="pl-set">
      <section class="pl-people"><h4>Who speaks</h4>
        <div class="pl-item pl-read"><div class="pl-sw"><span aria-hidden="true">📖</span><span><b>Teacher</b><small>Reads the page to you</small></span></div>${VOICE("T", "read", "Teacher")}</div>
        <div class="pl-item" role="group" aria-label="Explainer">${SW("ex", "💡", "Explainer")}${VOICE("E", "teach", "Explainer in English", LANG("en", "English"))}${VOICE("H", "hindi", "Explainer in Hinglish", LANG("hi", "Hinglish"))}</div>
        <div class="pl-item">${SW("key", "🔑", "Keywords")}${VOICE("K", "keyVoice", "Keywords")}</div>
        <div class="pl-item">${SW("talk", "🙋", "Student")}${VOICE("S", "student", "Student")}</div></section>
      <div class="pl-col">
      <section><h4>How it sounds</h4>${SW("people", "👥", "Own voices in stories", "Every person sounds different", "c")}${SW("tone", "🎭", "Changing tone", "Warm or serious, like the topic", "c")}${SW("live", "⚡", "Livelier", "More life, and a little faster", "c")}<button type="button" data-c="try" class="try">▶ Hear all voices and tones</button></section>
      <section class="pl-wake"><h4>Stay awake</h4>${SW("awake", "⏰", "Keep me awake", "A short question after a topic")}${SW("sounds", "🔔", "Small sounds", "Together with Keep me awake", "c")}</section>
      <section class="pl-place"><h4>This player</h4><div class="pl-sub" role="group" aria-label="Where the player sits"><span aria-hidden="true">📌</span><b>Place</b><span class="pl-seg"><button type="button" data-p="pin" title="Pin: fixed at the bottom of the page">Pinned</button><button type="button" data-p="float" title="Float: drag it anywhere">Floating</button></span></div></section></div></div></div>`;
document.body.append(box);
const gauge = document.createElement("div");
gauge.className = "pl-speed"; gauge.id = "pl-speed"; gauge.hidden = true; gauge.setAttribute("role", "group"); gauge.setAttribute("aria-label", "Reading speed");
gauge.innerHTML = `<b></b><button type="button" data-v="0.05" aria-label="A little faster">+</button><input type="range" min="0.5" max="2" step="0.05" aria-orientation="vertical" aria-label="Reading speed"><button type="button" data-v="-0.05" aria-label="A little slower">−</button><button type="button" data-v="1">Normal</button>`;
const loud = document.createElement("div");
loud.className = "pl-speed"; loud.id = "pl-vol"; loud.hidden = true; loud.setAttribute("role", "group"); loud.setAttribute("aria-label", "Volume");
loud.innerHTML = `<b></b><button type="button" data-v="0.1" aria-label="Louder">+</button><input type="range" min="0" max="1" step="0.05" aria-orientation="vertical" aria-label="Volume"><button type="button" data-v="-0.1" aria-label="Softer">−</button><button type="button" data-v="0"></button>`;
document.body.append(gauge, loud);
const $ = (s) => box.querySelector(s), more = $(".pl-more");
const range = $(".pl-seek input"), hms = (s) => { s = Math.max(0, Math.round(s)); const h = s / 3600 | 0, m = (s % 3600) / 60 | 0, x = String(s % 60).padStart(2, "0"); return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`; };
const inWords = (s) => { const m = Math.round(s / 60); return m < 1 ? "less than a minute" : m === 1 ? "1 minute" : `${m} minutes`; };
const put = (s, x) => { const e = $(s); if (e.textContent !== x) e.textContent = x; };
const total = () => at[at.length - 1];
let drag = false, marksOf = null;
const times = () => {
  const all = total() / cfg.speed, now = (drag ? +range.value : pos()) / cfg.speed, left = $(".pl-left");
  put(".pl-now", hms(now)); put(".pl-left", cfg.total ? hms(all) : "−" + hms(Math.max(0, Math.round(all) - Math.round(now))));
  left.title = cfg.total ? "The whole time. Press to see the time left" : "Time left. Press to see the whole time";
  left.setAttribute("aria-label", cfg.total ? `Whole time ${inWords(all)}` : `${inWords(all - now)} left`);
  if (!drag) { range.max = Math.max(1, Math.round(total())); range.value = Math.round(pos()); }
  range.disabled = !items.length;
  range.style.setProperty("--done", `${total() ? (now * cfg.speed / total()) * 100 : 0}%`);
  range.setAttribute("aria-valuetext", `${inWords(now)} of ${inWords(all)}`);
  if (navigator.mediaSession && navigator.mediaSession.setPositionState && state !== "stop" && all > 0) try { navigator.mediaSession.setPositionState({ duration: all, position: Math.min(all, now), playbackRate: 1 }); } catch (e) { /* not supported */ }
};
const marks = () => { $(".pl-marks").innerHTML = parts.map((q) => `<b style="left:${(at[q.k] / total()) * 100}%"></b>`).join(""); times(); };
const partName = (k) => { const n = partAt(k); return n < 0 ? "" : " · " + parts[n].name; };
setInterval(() => { if (state === "play" && !box.hidden) { times(); stayAwake(); } }, 500);
// While something plays, the screen stays on, so the laptop doesn't go to sleep. The browser lets go of it when the tab is hidden
let lock = null, asking = false, refused = false;
const stayAwake = () => {
  const on = state === "play" && !document.hidden, sign = $(".pl-awake");
  if (!on) { refused = false; if (lock) { const l = lock; lock = null; l.release().catch(() => {}); } }
  else if (!navigator.wakeLock) refused = true;
  else if (!lock && !asking && !refused) {
    asking = true;
    navigator.wakeLock.request("screen").then((l) => { asking = false; if (state !== "play") return l.release(); lock = l; l.addEventListener("release", () => { if (lock === l) lock = null; }); stayAwake(); }).catch(() => { asking = false; refused = true; stayAwake(); });
  }
  sign.hidden = !on || !(lock || refused); sign.textContent = refused ? "🌙 Screen may sleep" : "☀️"; sign.title = refused ? "This browser can't keep the screen on. Is the battery low? You can also raise the sleep time of your computer" : "The screen stays on while this plays";
};
const draw = () => {
  const on = state === "play", waiting = on && mode === "natural" && !here();
  const b = $('[data-p="play"]'), want = on ? "pause" : "play";
  if (b.dataset.i !== want) { b.dataset.i = want; b.innerHTML = ICO[want]; b.title = on ? "Pause" : "Play"; b.setAttribute("aria-label", b.title); }
  const asking = unasked() && wanted;
  const tell = (p, t) => put(`[data-p="${p}"] small`, t);
  const ex = $('[data-p="ex"]'), pr = detail.querySelector(".prose"), some = !!(pr && (pr.why || pr.talk));
  ex.disabled = !some || !!movie; ex.setAttribute("aria-pressed", some && cfg.ex !== false);
  const key = $('[data-p="key"]'), stud = $('[data-p="talk"]'), known = !!(pr && pr.words), chats = !!(pr && pr.why);
  key.disabled = !known || !!movie; key.setAttribute("aria-pressed", known && cfg.key !== false); tell("key", known ? "Explains names like Azure Front Door" : "This page has no keywords yet");
  stud.disabled = !chats || !!movie; stud.setAttribute("aria-pressed", chats && cfg.talk !== false); tell("talk", chats ? "Asks questions while you learn" : "The student is not on this page");
  const aw = $('[data-p="awake"]'); aw.hidden = !shared.awakeHere || !shared.awakeHere() || !!movie; aw.setAttribute("aria-pressed", !!cfg.awake); aw.closest("section").hidden = aw.hidden;
  tell("ex", some ? "Each topic in easy words, with examples" : "This page has no spoken explanations yet");
  // The languages of the explainer: one or both, at least one
  const hi = $('[data-p="hi"]'), en = $('[data-p="en"]'), can = some && hasHindi(pr), exOn = some && cfg.ex !== false && !movie, useHi = can && !!cfg.hi, useEn = !useHi || cfg.en !== false;
  hi.disabled = !can || !exOn; en.disabled = !exOn; hi.setAttribute("aria-pressed", useHi); en.setAttribute("aria-pressed", useEn);
  hi.title = !some ? "This page has no spoken explanations yet" : !pr.hi ? "Hinglish is not on this page yet" : !hindiVoice() ? "This device has no Hindi voice" : `Explain in Hinglish. Now ${useHi ? "on" : "off"}`;
  en.title = `Explain in English. Now ${useEn ? "on" : "off"}`;
  $(".pl-get").hidden = !asking; $(".pl-main").hidden = asking;
  ["back", "fwd"].forEach((p) => { $(`[data-p="${p}"]`).disabled = state === "stop"; });
  $('[data-p="prev"]').disabled = state === "stop" || !parts.length; $('[data-p="next"]').disabled = state === "stop" || !parts[partAt(i) + 1];
  const msg = note || (loading ? (prog < 1 && !cfg.got ? `Downloading the voice… ${Math.round(prog * 100)}%` : "Getting the voice ready…") : waiting ? "One moment…" : state === "stop" ? (movie ? "Press play to watch" : LabStudy.partNow() == null ? "Listen to this chapter" : "Listen to this lesson") : `${!on ? "Paused" : movie ? "🎬 Film" : items[i] && items[i].demo ? "🎭 " + (items[i].tone ? "Tone: " + TONES[items[i].tone].name : items[i].who ? "A person in a story" : items[i].role === "K" ? "Keywords" : "The page") : items[i] && items[i].who ? "🗣 " + items[i].who[0].toUpperCase() + items[i].who.slice(1) : ""}${drag ? partName(itemAt(+range.value)) : partName(i)}`);
  const clean = msg.replace(/^ · /, ""); put(".pl-msg", clean); $(".pl-msg").title = clean;
  // Who is speaking: the three people of the lesson, the one who speaks is lit
  const it = items[i], cast = $(".pl-who"), role = it && state !== "stop" && !movie && !note ? roleOf(it) : "";
  cast.hidden = !role; cast.querySelectorAll("b").forEach((b) => { b.classList.toggle("on", b.dataset.r === role); b.hidden = b.dataset.r === "S" && cfg.talk === false || b.dataset.r === "K" && (cfg.key === false || !known); });
  LabStudy.at(it && it.el, on && !movie && !!(it && it.el));
  stayAwake();
  if (marksOf !== at) { marksOf = at; marks(); } else times();
  document.querySelectorAll(".listen-btn").forEach((l) => l.classList.toggle("on", on && !movie));
  if (movie) movie.state(on && !waiting ? "play" : state);
  if (navigator.mediaSession) navigator.mediaSession.playbackState = on ? "playing" : state === "pause" ? "paused" : "none";
};
const fillVoices = () => {
  const opt = ([v, l]) => `<option value="${v}">${l}</option>`, group = (n, re) => `<optgroup label="${n}">${NATURAL.filter(([v]) => re.test(v)).map(opt).join("")}</optgroup>`;
  const all = group("Women", /^.f/) + group("Men", /^.m/), auto = (key, f) => { const was = cfg[key]; cfg[key] = ""; const v = f(); cfg[key] = was; return opt(["", `${NATURAL.find(([x]) => x === v)[1].split(" ·")[0]} · chosen for you`]); }, young = `<optgroup label="Young">${Object.entries(YOUNG).map(([k, y]) => opt([k, y[2]])).join("")}</optgroup>`;
  const fill = (e, html, v) => { e.innerHTML = html; e.value = v; };
  more.classList.toggle("no-voices", !canNatural);
  const at = (c) => more.querySelector(`[data-c="${c}"]`);
  fill(at("read"), all, cfg.voice); fill(at("teach"), auto("teach", teachN) + opt(["same", "Same as the page"]) + all, cfg.teach || "");
  fill(at("keyVoice"), auto("keyVoice", keyN) + opt(["same", "Same as Explain"]) + all, cfg.keyVoice || ""); fill(at("student"), young + all, studentN()); fill(at("hindi"), HINDI.map(([v, l]) => opt([v, SECOND.test(v) && !cfg.gotSecond ? `${l} · 85 MB, once` : l])).join(""), hindiN());
  ["people", "tone", "live", "sounds"].forEach((c) => at(c).setAttribute("aria-pressed", cfg[c] !== false));
};
// Pinned: a bar along the bottom that takes its own space. Floating: stay inside the window, wherever it was dragged
const place = (x, y) => {
  const pin = cfg.pin || !!movie || !!startFilm;
  box.classList.toggle("cinema", !!movie || !!startFilm);
  box.classList.toggle("pinned", pin);
  $('[data-p="pin"]').setAttribute("aria-pressed", !!cfg.pin); $('[data-p="float"]').setAttribute("aria-pressed", !cfg.pin);
  $("header").title = pin ? "" : "Drag to move";
  document.body.style.setProperty("--pl-h", pin && !box.hidden ? box.offsetHeight + "px" : "0px");
  if (pin) { box.style.left = box.style.top = ""; return; }
  const w = box.offsetWidth, h = box.offsetHeight;
  if (x == null) { x = innerWidth - w - 22; y = innerHeight - h - 84; }
  box.style.left = Math.max(8, Math.min(innerWidth - w - 8, x)) + "px";
  box.style.top = Math.max(8, Math.min(innerHeight - h - 8, y)) + "px";
};
// A longer message can make the pinned bar taller
if (window.ResizeObserver) new ResizeObserver(() => { if (cfg.pin || movie) place(cfg.x, cfg.y); }).observe(box);
const head = $("header");
head.addEventListener("pointerdown", (e) => {
  if (cfg.pin || movie || e.target.closest("button")) return;
  const r = box.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
  head.setPointerCapture(e.pointerId); box.classList.add("drag");
  const move = (m) => { cfg.x = m.clientX - dx; cfg.y = m.clientY - dy; place(cfg.x, cfg.y); };
  const up = () => { head.removeEventListener("pointermove", move); box.classList.remove("drag"); save(); };
  head.addEventListener("pointermove", move);
  head.addEventListener("lostpointercapture", up, { once: true });
});
addEventListener("resize", () => { if (!box.hidden) place(cfg.x, cfg.y); if (!more.hidden) showMore(true); const g = Object.keys(GAUGES).find((p) => !GAUGES[p].hidden); if (g) showGauge(g); });

// Safari only lets a page play sound later if it was started inside a click
let unlocked = false;
const unlock = () => { if (unlocked) return; unlocked = true; audio.src = wav(new Float32Array(1), 24000, [{ gap: 0.2, say: "" }]).url; audio.play().catch(() => {}); };
const pick = (v) => {
  const was = state;
  quiet(); forget(); note = ""; heardC = heardT = 0;
  cfg.voice = v; if (mode === "natural") startWorker();
  save(); regroup();
  if (was === "play") go(i); else { if (was === "pause") state = "pause"; draw(); }
};
range.addEventListener("input", () => { drag = true; draw(); });
range.addEventListener("keydown", (e) => { const d = { ArrowLeft: -10, ArrowDown: -10, ArrowRight: 10, ArrowUp: 10 }[e.key]; if (d) { e.preventDefault(); skip(d); } });
range.addEventListener("change", () => { drag = false; jump(itemAt(+range.value)); });
const open = async () => {
  await checked;
  wanted = true; if (cfg.shut) { cfg.shut = false; save(); }
  box.hidden = false; fillVoices(); draw(); place(cfg.x, cfg.y);
  if (!unasked()) play();
};
const from = (range) => { unlock(); startAt = range; open(); };
// A film is a list of lines with pictures (film.js); the player speaks them, and tells the film which line it is
const film = (m) => { unlock(); startAt = startEx = null; startFilm = m; box.classList.add("cinema"); open(); };
const say = (k, text) => { if (!movie) return; if (text) { items[k].say = text; forget(); regroup(); } note = ""; go(k); };
const explain = (h) => { unlock(); startAt = null; startEx = h; open(); };
const close = () => { const f = movie || startFilm; if (movie) keepPlace(); stop(); startAt = startEx = startFilm = null; if (movie) { const m = movie; movie = null; m.closed(); pane = null; items = []; i = 0; solo = false; forget(); clock(); draw(); } box.hidden = true; place(cfg.x, cfg.y); showGauge(); showMore(false); if (f) greet(); };
// Settings: what you choose once and then leave alone. One box for everything, above the player if there is room
const showMore = (on) => {
  more.hidden = !on; $('[data-p="more"]').setAttribute("aria-expanded", on);
  if (!on) return;
  showGauge(); fillVoices(); more.style.maxHeight = "";
  const r = box.getBoundingClientRect(), above = r.top - 16, below = innerHeight - r.bottom - 16, up = above >= Math.min(more.offsetHeight, below) || above > below;
  more.style.maxHeight = Math.max(160, up ? above : below) + "px"; more.style.top = (up ? r.top - more.offsetHeight - 8 : r.bottom + 8) + "px";
  more.style.left = Math.max(8, Math.min(innerWidth - more.offsetWidth - 8, r.right - more.offsetWidth)) + "px";
};
// Speed: any point between half and double. You hear it while you drag; a phone's own voice starts its sentence again
const speedBar = gauge.querySelector("input");
const setSpeed = (v, done) => {
  cfg.speed = Math.round(Math.max(0.5, Math.min(2, v)) * 100) / 100; const l = cfg.speed + "×";
  speedBar.value = cfg.speed; speedBar.setAttribute("aria-valuetext", l); gauge.querySelector("b").textContent = l;
  const b = $('[data-p="speed"]'); b.textContent = l; b.setAttribute("aria-label", "Reading speed " + l);
  audio.playbackRate = cfg.speed; times();
  if (done) { save(); if (state === "play" && mode === "device") go(i); }
};
// The two sliders stand above their buttons, only one at a time
const GAUGES = { speed: gauge, vol: loud };
const showGauge = (name) => Object.entries(GAUGES).forEach(([p, g]) => {
  const on = p === name, b = $(`[data-p="${p}"]`); g.hidden = !on; b.setAttribute("aria-expanded", on);
  if (!on) return;
  showMore(false); const r = b.getBoundingClientRect(), h = g.offsetHeight, w = g.offsetWidth;
  g.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
  g.style.top = Math.max(8, r.top - h - 8 > 0 ? r.top - h - 8 : Math.min(r.bottom + 8, innerHeight - h - 8)) + "px"; g.querySelector("input").focus({ preventScroll: true });
});
// Volume: you hear it while you drag; a device's own voice starts its sentence again
const volBar = loud.querySelector("input"), volBtn = $('[data-p="vol"]'), mute = loud.querySelector('[data-v="0"]');
volBtn.hidden = !canVol;
let before = full() || 1;                        // how loud it was before the sound was switched off
const setVol = (v, done) => {
  cfg.vol = Math.round(Math.max(0, Math.min(1, v)) * 100) / 100; const l = Math.round(cfg.vol * 100) + "%";
  audio.volume = cfg.vol; if (cfg.vol && done) before = cfg.vol;
  volBar.value = cfg.vol; volBar.setAttribute("aria-valuetext", l); loud.querySelector("b").textContent = l;
  mute.textContent = cfg.vol ? "Mute" : "Sound on"; volBtn.innerHTML = LOUD(cfg.vol); volBtn.title = cfg.vol ? `Volume ${l}` : "The sound is off"; volBtn.setAttribute("aria-label", volBtn.title);
  if (done) { save(); if (state === "play" && mode === "device") go(i); }
};
volBar.addEventListener("input", () => setVol(+volBar.value));
volBar.addEventListener("change", () => setVol(+volBar.value, true));
loud.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setVol(b === mute ? (cfg.vol ? 0 : before) : cfg.vol + +b.dataset.v, true); });
speedBar.addEventListener("input", () => setSpeed(+speedBar.value));
speedBar.addEventListener("change", () => setSpeed(+speedBar.value, true));
gauge.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setSpeed(b.dataset.v === "1" ? 1 : cfg.speed + +b.dataset.v, true); });
document.addEventListener("pointerdown", (e) => { if (!e.target.closest('.pl-speed, [data-p="speed"], [data-p="vol"]')) showGauge(); });
// Say it again in the new way, from the same sentence
const again = () => { save(); const was = state; quiet(); forget(); regroup(); if (was === "play") go(i); else { state = was; draw(); } };
const TRY = [["", "This is the voice that reads the page to you."], ["w", "And I'm the one who explains it. Welcome!", 1], ["q", "Hello, I'm the student. I'll ask what you may want to ask too.", 1, "", "S"], ["", "नमस्ते! मैं हर topic को simple Hinglish में explain करने के लिए यहाँ हूँ.", 1, "", "H"], ["", "And I tell you what a keyword means, when a new name comes up.", 1, "", "K"], ["l", "Imagine a parcel that crows like a rooster!", 1], ["q", "Now, who would notice if nothing happens?", 1], ["c", "Let's go through this slowly, one step at a time.", 1], ["t", "Monday, twenty past four. The payment is taken, and nobody comes."], ["s", "Be careful. A missing step makes no noise.", 1], ["k", "Remember this: somebody must notice the silence.", 1], ["", "Hello! I'm a person in one of the stories.", 0, "w1"], ["", "And so am I. We all sound a little different.", 0, "m1"]];
const tryOut = (one) => {
  const p = detail.querySelector(".pane"); if (!p) return;
  unlock(); if (movie) return; quiet(); load(p); solo = true;
  items = TRY.filter((x) => (!one || (x[3] ? "" : x[4] || (x[2] ? "E" : "T")) === one) && (x[4] !== "H" || hindiVoice())).slice(0, one ? 1 : 99).map(([tone, say, ex, who, role]) => { if (who) shared.cast["try-" + who] = who; const h = role === "H"; return { el: p, demo: true, role: h ? "E" : role, lang: h ? "hi" : "", say, tone, force: 1, ex: !!ex, who: who && "try-" + who, gap: 0.6, top: true, brk: true }; });
  regroup(); if (mode === "natural" && !worker) startWorker(); note = ""; go(0);
};
more.addEventListener("click", (e) => {
  const b = e.target.closest("button[data-c]"); if (!b) return;
  const c = b.dataset.c;
  if (c === "close") { showMore(false); $('[data-p="more"]').focus(); } else if (c === "try") tryOut(); else if (c === "hear") tryOut(b.dataset.r);
  else {
    cfg[c] = cfg[c] === false; fillVoices();
    if (c === "sounds") save(); else if (c === "people" && pane && !solo) { save(); sync(); } else again();
  }
});
more.addEventListener("change", (e) => {
  const c = e.target.dataset.c, v = e.target.value; if (!c) return;
  if (c === "read") return pick(v), fillVoices();
  cfg[c] = v; fillVoices(); again();
});
document.addEventListener("pointerdown", (e) => { if (!more.hidden && !e.target.closest('.pl-more, [data-p="more"]')) showMore(false); });
document.addEventListener("keydown", (e) => { if (e.key !== "Escape") return; const g = Object.keys(GAUGES).find((p) => !GAUGES[p].hidden); if (g) { e.stopPropagation(); showGauge(); $(`[data-p="${g}"]`).focus(); } else if (!more.hidden) { e.stopPropagation(); showMore(false); $('[data-p="more"]').focus(); } }, true);
// One language always stays on. To hear no explanations, there is the button Explain
export const language = (l, on) => {
  const other = l === "en" ? "hi" : "en", was = { en: cfg.en !== false, hi: !!cfg.hi }; was[l] = on;
  if (!was[l] && !was[other]) { note = "One language stays on. The switch “Explainer” turns both off"; return draw(); }
  cfg.en = was.en; cfg.hi = was.hi; save(); note = ""; sync(); draw();
};
box.addEventListener("click", (e) => {
  const b = e.target.closest("[data-p]"); if (!b) return;
  unlock();
  const p = b.dataset.p;
  if (p === "play") state === "play" ? pause() : unasked() ? open() : play();
  else if (p === "back") skip(-10);
  else if (p === "fwd") skip(10);
  else if (p === "prev") part(-1);
  else if (p === "next") part(1);
  else if (p === "more") showMore(more.hidden);
  else if (p === "left") { cfg.total = !cfg.total; save(); times(); }
  else if (p === "close") { cfg.shut = true; save(); close(); }
  else if (p === "ex") { cfg.ex = cfg.ex === false; save(); sync(); }
  else if (p === "en" || p === "hi") language(p, b.getAttribute("aria-pressed") !== "true");
  else if (p === "awake") shared.toggleAwake();
  else if (p === "key" || p === "talk") { cfg[p] = cfg[p] === false; save(); sync(); }
  else if (p === "pin" || p === "float") { cfg.pin = p === "pin"; save(); place(cfg.x, cfg.y); showMore(true); }
  else if (GAUGES[p]) showGauge(GAUGES[p].hidden ? p : "");
  else if (p === "later") { wanted = false; close(); }
  else { mode = cfg.mode = "natural"; save(); fillVoices(); play(); draw(); place(cfg.x, cfg.y); }
});
document.addEventListener("click", (e) => {
  if (!e.target.closest(".listen-btn")) return;
  unlock();
  if (!box.hidden && state === "play") pause(); else open();
});
// Leaving the page stops the reading
new MutationObserver(() => { if (pane && !pane.isConnected) { if (movie) return close(); stop(); forget(); pane = null; items = []; i = 0; clock(); draw(); }
  if (!box.hidden && state === "stop" && !startFilm && !detail.querySelector(".listen-btn, .prac-pane")) { box.hidden = true; place(cfg.x, cfg.y); }     // nothing to listen to here
}).observe(detail, { childList: true });
document.addEventListener("lab-mode", () => { sync(); draw(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) away(); });
addEventListener("pagehide", () => { away(); if (synth) synth.cancel(); });
if (navigator.mediaSession) [["play", () => play()], ["pause", pause], ["stop", stop], ["previoustrack", () => part(-1)], ["nexttrack", () => part(1)], ["seekbackward", () => skip(-10)], ["seekforward", () => skip(10)]].forEach(([a, f]) => { try { navigator.mediaSession.setActionHandler(a, f); } catch (e) { /* not supported */ } });

if (!cfg.first) { cfg.first = 1; cfg.pin = true; save(); }        // pinned from the start; "Float" is remembered after that
cfg.speed = cfg.speed || 1;
cfg.voice = NATURAL.some(([v]) => v === cfg.voice) ? cfg.voice : "af_heart";
setSpeed(cfg.speed); setVol(full());
checked.then(() => { if (canNatural && cfg.mode === "natural") mode = "natural"; if (!box.hidden) { fillVoices(); draw(); } });
export { keepPlace, play, pause, stop, skip, setSpeed, pick, unlock, unasked, showMore };
// Back or Next on the real screens: when the voice is in this box, it goes on with the screen that you chose
const turned = (box, one) => { if (state === "stop" || !items[i] || !box.contains(items[i].el)) return; const k = items.findIndex((it) => one.contains(it.el)); if (k >= 0) jump(k); };
window.LabReader = { turned, inLanguages: async (prose, en, hi) => (hi && inHinglish(prose) ? [...(cfg.en !== false ? [en] : []), await roman(hi, V)] : [en]), open: () => { unlock(); open(); }, pause, quiet: () => { if (state !== "stop" && !movie) stop(); }, playing: () => state === "play", voicesOf: () => { dress(); return items.map((it) => [it.who, it.nv, cfg.people !== false && it.who && deviceVoices().length ? (({ v, pitch }) => v && v.name + pitch)(deviceFor({ ...it, tone: "" })) : ""]); }, setCast: (c) => { shared.cast = c || {}; }, from, explain, film, say, close, sync, greet, explains, talks, build, speak, splits };       // from, explain, sync, explains: used by js/app; the rest: checks from the console
