/* Voice control: "Hey Hem, skip this topic". This file has the microphone, the wake words and what you see while it listens and works.
   commands.js understands the words, voice-actions.js does the work. For now it starts only on the pages in PAGES */
import { player, state, i, items, pause, play, unlock, duck } from "lab/player";
import { cfg, save } from "lab/voice-settings";
import { wakeAt, weakAt, plain, understand } from "lab/commands";
import { act } from "lab/voice-actions";
import { loadBrain, think } from "lab/brain";

const PAGES = ["arch-story"];
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const LOCAL = !!(SR && SR.available && SR.install && "processLocally" in SR.prototype);
// Who gets your voice when the browser's own online service is used
const WHO = /Edg\//.test(navigator.userAgent) ? "Microsoft" : /Chrome\//.test(navigator.userAgent) ? "Google" : "Apple";
const CHROME = /Chrome\//.test(navigator.userAgent);
const LANG = (navigator.languages || []).includes("en-IN") || /Kolkata|Calcutta/.test(Intl.DateTimeFormat().resolvedOptions().timeZone) ? "en-IN" : (navigator.languages || []).find((l) => /^en-/.test(l)) || "en-US";
const LISTEN = 8000, SILENCE = 2100, SOON = 1000, REST = 10 * 60e3;

/* ---------- What you see ---------- */
const btn = document.createElement("button");
btn.type = "button"; btn.className = "ear-btn"; btn.hidden = true; btn.title = "Control the lesson with your voice"; btn.innerHTML = "🎤<span> Hey Hem</span>"; btn.setAttribute("aria-label", "Voice control"); btn.setAttribute("aria-pressed", "false");
player.querySelector(".g-learn .pl-opts").append(btn);
const ear = document.createElement("section");
ear.className = "ear"; ear.hidden = true; ear.setAttribute("aria-label", "Voice control");
ear.innerHTML = `<div class="ear-ask" hidden></div>
  <div class="ear-bar"><button type="button" class="ear-orb" data-e="talk" title="Talk now, without “Hey Hem” (key m)" aria-label="Talk now"><i class="ear-ring"></i><i class="ear-ring"></i><i class="ear-spin"></i>
      <svg class="ear-mic" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="currentColor"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
      <span class="ear-wave" aria-hidden="true"><b></b><b></b><b></b><b></b><b></b></span>
      <svg class="ear-ok" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5" pathLength="1"/></svg><em class="ear-what" aria-hidden="true">?</em></button>
    <p><small class="ear-top"></small><span class="ear-text"></span></p><span class="ear-say" role="status"></span>
    <button type="button" class="ear-on-btn" data-e="on">Turn on</button><button type="button" data-e="mics" title="Choose the microphone" aria-label="Choose the microphone">🎙️</button><button type="button" data-e="help" title="What can I say?" aria-label="What can I say?">?</button><button type="button" data-e="off" title="Close, microphone off" aria-label="Close, microphone off">✕</button></div>`;
const glow = document.createElement("div"); glow.className = "ear-glow"; glow.setAttribute("aria-hidden", "true");
document.body.append(glow, ear);
const $ = (s) => ear.querySelector(s), bars = [...ear.querySelectorAll(".ear-wave b")];
// mood: wait (for "Hey Hem") | hear | work | done | what (not understood)
let mood = "off";
const show = (m, top, text = "") => {
  mood = m; ear.dataset.mood = m; document.body.classList.toggle("ear-on", m !== "off"); glow.className = `ear-glow ${m === "hear" || m === "work" ? m : ""}`;
  $(".ear-top").textContent = top || ""; $(".ear-text").textContent = text;
  if (m === "done" || m === "what") $(".ear-say").textContent = text || top;
};
const HELP = [
  ["Play", ["start playing", "stop", "pause", "slower", "faster", "louder", "change the voice"]],
  ["Again", ["repeat this", "repeat this section", "repeat this lesson", "start this chapter again", "say that again"]],
  ["Move on", ["skip this", "skip this paragraph", "previous topic", "next lesson", "next chapter", "go to the pattern map and start playing"]],
  ["Move the page", ["scroll down", "scroll up a little", "go to the top", "keep scrolling", "stop scrolling"]],
  ["Menus", ["go to the main menu", "show all topics", "hide the menu", "open architecture patterns", "go back"]],
  ["Press anything", ["show numbers", "click 5", "undo"]],
  ["Search", ["search for circuit breaker", "open the first one"]],
  ["Understand", ["explain this", "give me an example", "what is CQRS", "recap", "quiz me", "show the answer"]],
  ["Remember", ["highlight this", "take a note: check the outbox"]],
  ["Picture and colours", ["enlarge the picture", "zoom in", "close", "dark mode", "focus mode"]],
  ["You", ["where am I", "how much time is left", "I'm sleepy", "student off", "stop listening"]],
];
const ask = $(".ear-ask");
const shut = () => { ask.hidden = true; ask.dataset.is = ""; ask.innerHTML = ""; };
const help = () => {
  ask.dataset.is = "help";
  ask.innerHTML = `<h3>What can I say?</h3><p>Say <b>“Hey”</b> or <b>“Hey Hem”</b>, then what you want, <b>in your own words</b>. These are only examples. You can also press them.</p>
    <dl>${HELP.map(([n, l]) => `<div><dt>${n}</dt><dd>${l.map((c) => `<button type="button" data-say="${c}">${c}</button>`).join("")}</dd></div>`).join("")}</dl>
    <label><input type="checkbox" data-e="wake"${cfg.wake === false ? "" : " checked"}> Wait for “Hey” all the time. Off: it listens only after you press 🎤</label>
    <p class="ear-where">${cfg.mic === "local" ? "Your voice stays on this computer." : `When somebody speaks near the computer, the sound goes to ${WHO}, which writes down the words.`} What you mean is worked out in this browser by a small open language model. <button type="button" data-e="where">Change</button></p>
    <button type="button" class="ear-x" data-e="shut" aria-label="Close">✕</button>`;
  ask.hidden = false;
};
// The first time: how may your voice be understood? Nothing is recorded or downloaded before you choose
const choose = async (problem = "") => {
  let can = "unavailable"; if (LOCAL) try { can = await SR.available({ langs: [LANG], processLocally: true }); } catch (e) { /* not there */ }
  const local = can !== "unavailable";
  show("ask", "Voice control"); ear.hidden = false;
  ask.innerHTML = `<h3>Say “Hey Hem”, then what you want</h3><p>For example: “Hey Hem, skip this topic”. ${problem || "First, choose how your voice is understood:"}</p>
    <div class="ear-ways">${local ? `<button type="button" data-e="local"><b>🔒 On this computer</b><span>Your voice stays here. ${can === "available" ? "It is ready to use." : "Chrome downloads a language pack once, about 60 MB."}</span></button>` : ""}
      <button type="button" data-e="cloud"><b>☁️ With ${WHO}'s service</b><span>It works at once. ${CHROME ? `When somebody speaks near the computer, that sound goes to ${WHO}` : `While the microphone is on, everything it hears goes to ${WHO}`}, also from other people in the room.</span></button></div>
    <p class="ear-where">This page records nothing. The microphone is off while you are in another tab.</p>
    <button type="button" class="ear-x" data-e="off" aria-label="Close">✕</button>`;
  ask.hidden = false;
};

/* ---------- The microphone ---------- */
let on = false, rec = null, stream = null, ctx = null, meter = null, tape = null, from = 0, fails = 0, lastUse = 0, dictate = "", offer = "", held = false, named = false, wakeT, quietT, hintT, no = false, job = 0;
const beep = (hz) => { if (!ctx) return; const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime; o.frequency.setValueAtTime(hz[0], t); o.frequency.setValueAtTime(hz[1], t + 0.09); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.07, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.26); };
// The bars move with your voice; without a sound track (Safari) they move by themselves
const level = () => {
  if (!on) return;
  requestAnimationFrame(level); if (mood !== "hear") return;
  if (!meter) return ear.classList.add("auto");
  const d = new Uint8Array(meter.frequencyBinCount); meter.getByteFrequencyData(d);
  bars.forEach((b, k) => { const v = d.slice(5 + k * 16, 21 + k * 16).reduce((a, x) => a + x, 0) / 16 / 255; b.style.transform = `scaleY(${(0.18 + v * 0.95).toFixed(2)})`; });
};
// The page itself notices that somebody speaks: clearly louder than the sound of the last seconds (the lesson, a fan). Only then the
// sound goes to the speech service, half a second late (tape), so the first word isn't lost. A lesson that plays gets quiet too (duck)
let past = [], loud = [], heard = [], duckT, till = 0, began = 0, over = false, was = "", still = 0;
// What happened in the last minutes, only in the memory of this tab: LabEar.log() helps to find out why it didn't work
const log = [], note = (...x) => { log.push(`${new Date().toTimeString().slice(0, 8)} ${x.join(" ")}`); if (log.length > 150) log.shift(); };
let top = 0; setInterval(() => { if (on && meter) { note(`loudest ${top.toFixed(4)}, usual ${([...past].sort((a, b) => a - b)[Math.floor(past.length * 0.9)] || 0).toFixed(4)}, ${state}, ${mood}, sound ${ctx.state}`); top = 0; } }, 5000);
const wave = new Float32Array(1024), DELAY = 0.5, LONG = 7000;
const gate = () => !!meter && cfg.wake !== false, near = (yes) => ear.classList.toggle("near", yes);
const nobody = () => { if (till && Date.now() - began >= LONG) { past = past.concat(heard).slice(-90); } till = 0; near(false); if (mood === "hear" || mood === "work") return; const r = rec; rec = null; if (r) try { r.abort(); } catch (e) { /* already off */ } };
setInterval(() => {
  if (!on || !meter) return;
  meter.getFloatTimeDomainData(wave); const v = Math.sqrt(wave.reduce((a, x) => a + x * x, 0) / wave.length), now = Date.now();
  ear.style.setProperty("--lv", Math.min(1, Math.sqrt(v * 6)).toFixed(2));          // the ring round the microphone moves with every sound
  still = v < 1e-6 ? still + 1 : 0; top = Math.max(top, v);
  if (still === 90 && mood === "wait") { show("wait", "No sound from this microphone. Choose another one with 🎙️"); note("silent microphone"); }
  if (!gate()) return;
  if (state !== was) { was = state; past = []; loud = []; }                        // the lesson started or stopped: other sounds now
  if (mood === "hear" || mood === "work") { loud = []; till = 0; return; }
  const usual = [...past].sort((a, b) => a - b)[Math.floor(past.length * 0.9)] || 0, more = v > Math.max(0.0025, usual * 1.5);
  if (till) { heard.push(v); if (more) till = Math.min(began + LONG, Math.max(till, now + 1800)); if (now >= till) nobody(); return; }
  loud.push(more); loud = loud.slice(-5); past.push(v); past = past.slice(-90);
  if (past.length > 14 && loud.filter(Boolean).length > 2) {
    loud = []; heard = []; began = now; till = now + 3200; note("somebody speaks", v.toFixed(4)); over = state === "play"; near(true); listen();
    if (over) { duck(true); clearTimeout(duckT); duckT = setTimeout(() => duck(false), 2800); }
  }
}, 45);
// Microphones: the computer's own, a headset, a monitor. "Automatic" is the one the computer uses
const mics = async () => { try { return (await navigator.mediaDevices.enumerateDevices()).filter((m) => m.kind === "audioinput" && m.label && !/^(default|communications)$/.test(m.deviceId) && !/virtual|zoomaudio|blackhole/i.test(m.label)); } catch (e) { return []; } };
const first = async () => { try { return ((await navigator.mediaDevices.enumerateDevices()).find((m) => m.kind === "audioinput" && m.deviceId === "default") || {}).label || ""; } catch (e) { return ""; } };
const short = (s) => s.replace(/^Default - /, "").replace(/ \((?:[0-9a-f]{4}:[0-9a-f]{4}|Built-in)\)/gi, "").replace(/ \(Bluetooth\)/i, "");
let usual = "";
const reopen = async () => {
  if (!on || !CHROME) return; const r = rec; rec = null; if (r) try { r.abort(); } catch (e) { /* already off */ }
  if (stream) stream.getTracks().forEach((t) => t.stop()); meter = tape = null; till = 0; still = 0; near(false); duck(false);
  try { await openMic(); } catch (e) { return trouble(denied(e)); }
  note("microphone", stream.getAudioTracks()[0].label);
};
// A headset came or went: take the chosen microphone when it is there, else the computer's choice
const changed = async () => {
  if (!on || !stream) return; const t = stream.getAudioTracks()[0], list = await mics(), chosen = list.find((m) => m.deviceId === cfg.micId);
  if (t.readyState === "ended" || (chosen ? t.label !== chosen.label : await first() !== usual)) { await reopen(); if (on && mood === "wait") { show("wait", "Microphone:", short(stream.getAudioTracks()[0].label)); clearTimeout(hintT); hintT = setTimeout(() => { if (on && mood === "wait") idle(); }, 3500); } }
};
let changeT; if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener("devicechange", () => { clearTimeout(changeT); changeT = setTimeout(changed, 900); });
const pickMic = async () => {
  if (!on) return; const list = await mics(), sel = list.some((m) => m.deviceId === cfg.micId) ? cfg.micId : "", esc = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const row = (id, name, more) => `<button type="button" data-mic="${id}" aria-pressed="${id === sel}"><b>${id === sel ? "✓ " : ""}${esc(name)}</b><span>${more}</span></button>`;
  ask.innerHTML = `<h3>Which microphone?</h3><p>Choose one and speak. The ring round the microphone below must move.</p>
    <div class="ear-ways">${row("", "Automatic", `The one your computer uses${await first() ? `: ${esc(short(await first()))}` : ""}`)}${list.map((m) => row(m.deviceId, short(m.label), /bluetooth|airpods|wh-|wf-|buds|headset/i.test(m.label) ? "Near your mouth. With Bluetooth, the lesson can sound less clear while the microphone is on" : /built-in|macbook/i.test(m.label) ? "In the computer" : "Connected")).join("")}</div>
    <button type="button" class="ear-x" data-e="shut" aria-label="Close">✕</button>`;
  ask.hidden = false; ask.dataset.is = "mics";
};
const openMic = async () => {
  // Chrome can listen to our own sound track: with it, the browser takes the voice of the lesson out of the sound
  if (CHROME && navigator.mediaDevices) {
    const want = { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, d = navigator.mediaDevices, id = cfg.micId;
    const there = id && (await mics()).some((m) => m.deviceId === id);                  // the chosen one isn't connected: the computer's own choice
    try { stream = await d.getUserMedia({ audio: there ? { ...want, deviceId: { exact: id } } : want }); } catch (e) { if (!there || e.name === "NotAllowedError") throw e; stream = await d.getUserMedia({ audio: want }); }
    stream.getAudioTracks()[0].addEventListener("ended", () => setTimeout(changed, 300)); usual = await first();
    ctx = ctx || new AudioContext(); if (ctx.state === "suspended") ctx.resume().catch(() => {});
    meter = ctx.createAnalyser(); meter.fftSize = 1024; meter.smoothingTimeConstant = 0.6; const src = ctx.createMediaStreamSource(stream), late = ctx.createDelay(1), out = ctx.createMediaStreamDestination(); late.delayTime.value = DELAY; src.connect(meter); src.connect(late).connect(out); tape = out.stream; past = [];
  }
};
const listen = () => {
  if (!on || rec || document.hidden || gate() && !till && mood !== "hear") return;
  const r = rec = new SR(); from = 0;
  r.lang = LANG; r.continuous = true; r.interimResults = true; r.maxAlternatives = 3;
  if (cfg.mic === "local") { r.processLocally = true; try { r.phrases = [new SpeechRecognitionPhrase("Hey Hem", 6)]; } catch (e) { /* no hints here */ } }
  r.onresult = (e) => { if (r === rec) { note("heard", [...e.results].slice(from).map((q) => q[0].transcript + (q.isFinal ? " ." : "")).join(" / ")); fails = 0; hear(e.results); } };
  r.onerror = (e) => {
    if (r === rec) note("error", e.error, e.message || "");
    if (r !== rec || e.error === "no-speech" || e.error === "aborted") return;
    if (/not-allowed|audio-capture/.test(e.error)) return trouble("The microphone isn't allowed. Click the icon beside the web address and allow it, then try again.");
    if (e.error === "language-not-supported" && cfg.mic === "local") { off(); return choose("The language pack isn't on this computer yet. You can try again, or choose the other way:"); }
    if (++fails > (e.error === "network" ? 1 : 3)) trouble(e.error === "network" ? "No connection to the speech service. Try again later." : "This browser can't understand speech at the moment.");
  };
  r.onend = () => { if (r !== rec) return; rec = null; if (on) setTimeout(listen, 150 + fails * 600); };      // it ends by itself after a silence
  try { const track = tape && tape.getAudioTracks()[0]; if (track) r.start(track); else r.start(); } catch (e) { rec = null; if (++fails > 3) trouble("This browser can't understand speech at the moment."); else setTimeout(listen, 500); }
};
const deaf = () => { const r = rec; rec = null; if (r) try { r.abort(); } catch (e) { /* already off */ } if (cfg.wake !== false) setTimeout(listen, 120); };     // forget what was said so far
const trouble = (t) => { no = true; off(true); show("what", "Voice control", t); ear.hidden = false; setTimeout(() => { if (!on && ask.hidden) { ear.hidden = true; show("off"); } }, 12000); };
const denied = (e) => e.name === "NotFoundError" ? "I found no microphone." : /system/i.test(e.message) ? "Your computer doesn't let the browser use the microphone. On a Mac: System Settings, Privacy & Security, Microphone, switch your browser on." : "The microphone isn't allowed. Click the icon beside the web address and allow it, then try again.";
const start = async () => {
  if (cfg.mic !== "local" && cfg.mic !== "cloud") return choose();
  shut(); ear.hidden = false; show("work", "Starting the microphone…");
  try { await openMic(); } catch (e) { return trouble(denied(e)); }
  loadBrain(); on = true; still = 0; note("on", stream ? stream.getAudioTracks()[0].label : "no own track", cfg.mic, LANG, "sound", ctx ? ctx.state : "-"); cfg.ear = "on"; save(); fails = 0; lastUse = Date.now(); btn.setAttribute("aria-pressed", "true"); level();
  if (cfg.wake === false) { attend(false); } else { idle(); listen(); }
};
const off = (keep) => {
  clearTimeout(wakeT); clearTimeout(quietT); job++;
  on = false; const r = rec; rec = null; if (r) try { r.abort(); } catch (e) { /* already off */ }
  if (stream) stream.getTracks().forEach((t) => t.stop()); stream = meter = tape = null; till = 0; near(false); duck(false); btn.setAttribute("aria-pressed", "false");
  if (!keep) { shut(); ear.hidden = true; show("off"); }
  here();
};
const local = async () => {
  shut(); show("work", "Getting the language pack…", "Chrome downloads it once");
  let ok = false; try { ok = await SR.available({ langs: [LANG], processLocally: true }) === "available" || await SR.install({ langs: [LANG] }); } catch (e) { /* refused */ }
  if (!ok) return choose("Chrome couldn't download the language pack on this computer. You can try again later, or choose the other way:");
  cfg.mic = "local"; save(); start();
};

/* ---------- Hearing: the wake words, then the command ---------- */
const idle = () => {
  dictate = offer = ""; clearTimeout(wakeT); clearTimeout(quietT); if (gate() && !till) nobody();
  if (cfg.wake === false) { const r = rec; rec = null; if (r) try { r.abort(); } catch (e) { /* off */ } show("wait", "Press 🎤 and speak"); }
  else show("wait", "Say", "“Hey, …”");
};
const goOn = () => { const h = held; held = false; if (h && state === "pause") play(); };
// It listens to you. The lesson waits. word: woken by "Hey Hem", so the command comes after it
const attend = (word, label = "I'm listening…") => {
  if (!on) return; job++; named = word; lastUse = Date.now(); unlock();
  clearTimeout(duckT); if (state === "play") { held = true; pause(); }
  if (mood !== "hear") beep([660, 880]);
  show("hear", dictate === "note" ? "Your note…" : dictate === "search" ? "Search for…" : label); listen();
  clearTimeout(wakeT); wakeT = setTimeout(() => { if (mood === "hear") { idle(); goOn(); } }, LISTEN);
};
// A command that can't get longer is done sooner; after "search for" more words may come
const whole = (cmd) => { const c = !dictate && understand(cmd); return c && !(c.own && c.p < 0.9) && !/^(guess|search|what|open|note|speed|skip|lesson|result|scroll|press)$/.test(c.do); };
// The lesson itself says it at this moment
const flat = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const read = (s) => state === "play" && items.slice(Math.max(0, i - 2), i + 2).some((x) => x.say && flat(x.say).includes(flat(s)));
const hear = (results) => {
  if (mood === "work") return;
  if (till) till = Math.min(began + 12000, Math.max(till, Date.now() + 1700));        // words still come: wait for the end of the sentence
  const list = [...results].slice(from), text = list.map((r) => r[0].transcript).join(" ").replace(/\s+/g, " "), last = results[results.length - 1], final = last.isFinal;
  let at = wakeAt(text), said = text;
  // Heard differently: another guess may have the wake words
  if (at < 0 && final) { const alt = [...last].map((a) => a.transcript).find((t) => wakeAt(t) >= 0); if (alt) { said = alt; at = wakeAt(alt); }
    else if (mood !== "hear") for (const a of last) { const k = weakAt(a.transcript, over && till > 0); if (k >= 0 && !read(a.transcript.slice(k))) { said = a.transcript; at = k; break; } } }
  if (mood !== "hear") {
    if (final) from = results.length;
    // Without "Hey Hem": a whole command counts too, two words or more while the lesson plays. Not if the lesson itself says it
    if (at < 0 && final && cfg.wake !== false && text && mood !== "work") {
      const one = list[list.length - 1][0].transcript.trim();
      if (plain(one) && !read(one) && (state !== "play" || / /.test(one))) { attend(false); return work(one, [...last].slice(1).map((a) => a.transcript)); }
      note("no wake words"); if (!ear.classList.contains("more")) show("wait", `I heard “${text.slice(-60)}”. Start with`, "“Hey”"); clearTimeout(hintT); hintT = setTimeout(() => { if (on && mood === "wait") idle(); }, 4000); }
    if (at < 0 || cfg.wake === false || state === "play" && items[i] && wakeAt(items[i].say) >= 0) return;
    if (final) from = results.length - 1;
    attend(true);
  }
  const cmd = (at >= 0 ? said.slice(at) : said).trim(); if (!cmd) { if (final) from = results.length; return; }
  $(".ear-text").textContent = cmd; clearTimeout(wakeT); clearTimeout(quietT);
  const others = final ? [...last].slice(1).map((a) => { const k = wakeAt(a.transcript); return k >= 0 ? a.transcript.slice(k) : a.transcript; }) : [];
  if (named && at < 0) others.push(...[1, 2, 3].map((k) => cmd.split(" ").slice(k).join(" ")));       // "Hey Hem" was changed to another word at the end
  quietT = setTimeout(() => work(cmd, others), final ? (dictate === "note" ? 900 : 60) : dictate === "note" ? 2600 : whole(cmd) ? SOON : SILENCE);
};

/* ---------- Working on it ---------- */
const LABEL = { search: "Searching…", open: "Looking for it…", what: "Looking it up…", explain: "Finding simple words…", example: "Finding an example…", result: "Opening it…", chapter: "Opening the chapter…", lesson: "Opening the lesson…", note: "Writing it down…", mark: "Marking it…" };
const work = async (cmd, others = []) => {
  clearTimeout(wakeT); clearTimeout(quietT); const my = ++job, d = dictate; lastUse = Date.now();
  let c = understand(cmd, ...others);
  if (offer && /^(yes|yeah|yep|ya|ok|okay|sure|please|correct|right|haan?|do it|search|search for it)\b/i.test(cmd)) c = typeof offer === "string" ? { do: "search", q: offer } : offer;
  else if (offer && /^(no|nope|nahi)\b/i.test(cmd) && cmd.split(" ").length < 4) c = { do: "nothing" };
  offer = "";
  if (c && c.q) c.also = others.map((o) => understand(o)).filter((o) => o && o.do === c.do && o.q !== c.q).map((o) => o.q);
  if (d && !(c && /^(nothing|micoff)$/.test(c.do))) c = d === "note" ? { do: "note", text: cmd } : { do: "search", q: cmd.toLowerCase() };
  dictate = ""; deaf();
  if (!c) return unknown(cmd);
  show("work", LABEL[c.do] || "Working on it…", cmd);
  const was = held, [r] = await Promise.all([act(c, was), new Promise((ok) => setTimeout(ok, 750))]);
  if (my !== job) return; if (r.off) { no = true; off(); return goOn(); }
  if (r.stay && !r.offer) held = false;
  offer = r.offer || "";
  if (r.help) help(); else if (!ask.hidden && c.do !== "nothing") shut();
  show(r.bad ? "what" : "done", r.more ? r.t : cmd, r.more || r.t); ear.classList.toggle("cheer", !!r.cheer); ear.classList.toggle("more", !!r.more);
  if (!r.bad) beep([880, 1175]);
  if (!r.offer) goOn(); after(r, my);
};
const unknown = (cmd) => { show("what", `I heard: “${cmd}”`, "I don't know that one"); ear.classList.remove("cheer", "more"); after({ ask: true, t: "Say it in another way, or press ? for all commands", bad: true }, job); };
const after = (r, my) => {
  // Something to choose or to write next: no need to say "Hey Hem" again. Not while the lesson speaks
  const ms = r.more ? Math.min(14000, 2500 + r.more.length * 55) : r.long || r.bad ? 4200 : 2300;
  if (typeof r.ask === "string") { dictate = r.ask; setTimeout(() => { if (my === job && on) attend(false); }, 900); return; }
  const end = () => { if (my !== job) return; if (till && on) return setTimeout(end, 300);      // you speak already: first listen
    ear.classList.remove("cheer", "more"); if (!on) return; if (r.ask && state !== "play") attend(false, r.t); else { idle(); goOn(); } };
  setTimeout(end, r.ask ? 1700 : ms);
};

/* ---------- Buttons, the key m, and when it goes off ---------- */
// Switched off by you: it doesn't come back or ask again by itself, only with the button in the player
const quit = () => { cfg.ear = "off"; save(); off(); goOn(); };
const talk = () => { if (!on) return start(); if (mood === "hear") { idle(); return goOn(); } deaf(); attend(false); };
btn.addEventListener("click", () => { if (on && cfg.wake === false) talk(); else if (on) quit(); else if (!ask.hidden) off(); else start(); });
ear.addEventListener("click", (e) => {
  const b = e.target.closest("button, input"); if (!b) return; const a = b.dataset.e;
  if ("mic" in b.dataset) { cfg.micId = b.dataset.mic; save(); return reopen().then(() => { if (on) pickMic(); }); }
  if (a === "mics") return ask.dataset.is === "mics" ? shut() : pickMic();
  if (b.dataset.say) { shut(); if (state === "play") { held = true; pause(); } return work(b.dataset.say); }
  if (a === "talk") talk(); else if (a === "help") { if (ask.hidden || ask.dataset.is === "mics") help(); else shut(); } else if (a === "shut") shut();
  else if (a === "on") start(); else if (a === "off") quit(); else if (a === "where") { const h = held; off(); held = h; choose(); }
  else if (a === "wake") { cfg.wake = b.checked; save(); idle(); if (cfg.wake) listen(); }
  else if (a === "cloud") { cfg.mic = "cloud"; save(); start(); } else if (a === "local") local();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !ask.hidden) { e.stopPropagation(); return on ? shut() : off(); }
  if (e.key !== "m" || !on || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  e.preventDefault(); talk();
}, true);
// Another tab: the microphone is off there. Ten minutes with nothing said and nothing playing: off
let slept = false;
document.addEventListener("visibilitychange", () => { if (document.hidden) { if (on) { slept = true; off(); } } else if (slept) { slept = false; start(); } });
setInterval(() => { if (on && state !== "play" && mood === "wait" && Date.now() - lastUse > REST) off(); else if (state === "play") lastUse = Date.now(); }, 20000);
const here = () => { btn.hidden = !SR || !PAGES.includes(location.hash.slice(1).split("/")[0]) && !on; };
addEventListener("hashchange", here); here();
// A lesson with voice control: the bar asks to turn the microphone on. Once you did that, it comes on by itself when the lesson plays
const invite = async () => {
  if (!SR || on || no || cfg.ear === "off" || document.hidden || !ask.hidden) return;
  const there = PAGES.includes(location.hash.slice(1).split("/")[0]);
  if (mood === "invite") { if (!there) { ear.hidden = true; show("off"); } else if (state !== "play" || cfg.ear !== "on") return; }
  if (!there || mood !== "off" && mood !== "invite") return;
  if (state === "play" && cfg.ear === "on" && cfg.mic) { let p = {}; try { p = await navigator.permissions.query({ name: "microphone" }); } catch (e) { /* it can't tell */ } if (on) return; if (p.state === "granted") return start(); }
  if (mood === "invite") return; show("invite", "The microphone is off", "Talk to this lesson: “Hey, start”"); ear.hidden = false;
};
setInterval(invite, 700);
window.LabEar = { think, understand, hear, work, help, log: () => log.join("\n"), state: () => ({ on, mood, held }) };      // for checks from the console
