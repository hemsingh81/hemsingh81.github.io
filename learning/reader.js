/* Listen to a chapter: reads the open note aloud, highlights the sentence being read, keeps it in view,
   and shows a small player that can be dragged anywhere.
   Two kinds of voice:
   - natural: a speech model running on this computer (voice-worker.js), needs WebGPU and one big download
   - device:  the voices built into the browser or phone, ready at once */
(() => {
  const detail = document.getElementById("detail");
  const V = new URL(document.currentScript.src).search;
  const KEY = "lab-reader";
  let cfg = {};
  try { cfg = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { /* defaults */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* private mode */ } };

  /* ---------- 1. Written text → what a person would say ---------- */
  const SAY = [
    [/https?:\/\/\S+/g, "the link on screen"],
    [/\b(\d{4})-(\d\d)-(\d\d)\b/g, (m, y, mo, d) => (+mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31 ? `${+d} ${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][mo - 1]} ${y}` : m)],
    [/\be\.g\.,?/gi, "for example,"], [/\bi\.e\.,?/gi, "that is,"], [/\betc\./gi, "and so on."], [/\bvs\.?(?=\s)/gi, "versus"],
    [/\bCI\/CD\b/g, "C I C D"], [/\bTCP\/IP\b/g, "T C P I P"], [/\bI\/O\b/g, "I O"], [/\bRU\/s\b/g, "R U per second"], [/\b24\/7\b/g, "24 7"], [/\bpub\/sub\b/gi, "pub sub"],
    [/₹\s?([\d,.]*\d)/g, "$1 rupees"], [/€\s?([\d,.]*\d)/g, "$1 euros"], [/\s*−\s*(?=\d)/g, " minus "], [/\s+–\s+/g, ", "],
    [/\bC#/g, "C sharp"], [/\bF#/g, "F sharp"], [/(^|[\s(])\.NET\b/g, "$1dot net"], [/\bASP\.NET\b/g, "A S P dot net"],
    [/\bK8s\b/gi, "Kubernetes"], [/\bkubectl\b/g, "kube control"], [/\bnginx\b/gi, "engine x"], [/\bIaC\b/g, "infrastructure as code"], [/\bPostgreSQL\b/g, "Postgres"],
    [/\bN-(\d)\b/g, "N minus $1"], [/\bp(50|90|95|99)(\.9+)?\b/gi, "P $1$2"],
    [/(\d)\s?×(?!\s*\d)/g, "$1 times"], [/\s*×\s*/g, " times "], [/\s*÷\s*/g, " divided by "], [/\s*→\s*/g, ", then "], [/\s*←\s*/g, " from "], [/\s*↔\s*/g, " and "],
    [/≈\s*|~(?=\d)/g, "about "], [/≥\s*/g, "at least "], [/≤\s*/g, "at most "], [/±\s*/g, "plus or minus "], [/\s*≠\s*/g, " is not "], [/∞/g, "infinity"], [/²/g, " squared"], [/³/g, " cubed"],
    [/(\d)\s*[–-]\s*(?=\d)/g, "$1 to "], [/\s*[·•]\s*/g, ", "], [/[✅✓✔]/g, "yes"], [/[❌✗✘]/g, "no"],
    [/(\d)\s?[µμ]s\b/g, "$1 microseconds"], [/(\d)\s?ms\b/g, "$1 milliseconds"], [/\b1 (millisecond|microsecond)s\b/g, "1 $1"],
    [/(\d)\s?([KMGTP])i?B\b/g, (m, n, u) => `${n} ${{ K: "kilobytes", M: "megabytes", G: "gigabytes", T: "terabytes", P: "petabytes" }[u]}`],
    [/\/(s|sec)\b/g, " per second"], [/(\d)%/g, "$1 percent"], [/\s*&\s*/g, " and "],
    [/\b(AKS|ACA|ACR|APIM|SLA|SLO|SLI|LTS|VPA|HPA|CLI|SDK|DLQ|TTL|RPO|RTO|RBAC|DNS|CDN|ACID|LLM|CQRS|JWT|TLS|IOPS)(s?)\b/g, (m, a, s) => (/^(ACID|IOPS|RBAC)$/.test(a) ? { ACID: "acid", IOPS: "eye ops", RBAC: "are back" }[a] : a.split("").join(" ") + (s ? "'s" : ""))],
    [/([a-z])\/(?=[a-z])/gi, "$1 or "], [/([a-z])([A-Z][a-z])/g, "$1 $2"], [/_+/g, " "], [/[`*{}[\]|<>\\]/g, " "],
    [/[\p{Extended_Pictographic}\u{FE0F}\u{20E3}\u{200D}]/gu, " "], [/\s*—\s*/g, ", "], [/\s+/g, " "], [/\s+([,.;:!?])/g, "$1"], [/,\s*,/g, ","],
  ];
  const speak = (t) => SAY.reduce((s, [a, b]) => s.replace(a, b), t).trim().replace(/^[,;:.]\s*/, "");

  /* ---------- 2. The page → a list of things to say ----------
     Each item: { say, gap: silence after it (seconds), el, s, e: where it sits in el's text (none = all of el) } */
  const NOT_TEXT = "button, svg, .sec-ask, .mermaid, .fig-bar, script, style";
  const nodesOf = (el) => {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement.closest(NOT_TEXT) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    const out = []; while (w.nextNode()) out.push(w.currentNode); return out;
  };
  const MAX = 220;                                 // characters in one breath; the model rushes through longer ones
  const seg = window.Intl && Intl.Segmenter ? new Intl.Segmenter("en", { granularity: "sentence" }) : null;
  const cut = (text) => {
    let parts = seg ? [...seg.segment(text)].map((x) => [x.index, x.index + x.segment.length]) : [[0, text.length]];
    // Very short pieces sound odd alone, so they join the one before
    parts = parts.reduce((a, p) => { const l = a[a.length - 1]; if (l && (p[1] - p[0] < 25 || l[1] - l[0] < 25) && p[1] - l[0] <= MAX) l[1] = p[1]; else a.push(p); return a; }, []);
    return parts.flatMap(([s, e]) => {
      const out = [];
      while (e - s > MAX) {
        const w = text.slice(s, s + MAX);
        let k = Math.max(w.lastIndexOf(", "), w.lastIndexOf("; "), w.lastIndexOf(": "), w.lastIndexOf(" — "));
        if (k < MAX * 0.4) k = w.lastIndexOf(" ");
        if (k <= 0) k = MAX - 1;
        out.push([s, s + k + 1]); s += k + 1;
      }
      out.push([s, e]); return out;
    });
  };
  const CODE = ["Here is a code example. Have a look at it on the screen.", "The next part is code. Take a moment to read it on the screen.", "There is some code here for you to look at."];
  const PICTURE = ["Have a look at the diagram here.", "There is a diagram on the screen. Follow the arrows for a moment.", "The next diagram shows the same idea as a picture."];
  const build = (pane) => {
    const items = []; let nCode = 0, nPic = 0;
    const add = (el, gap, { before = "", from = null } = {}) => {
      const text = (from || nodesOf(el)).map((n) => n.data).join("");
      const off = from && from.length ? nodesOf(el).slice(0, nodesOf(el).indexOf(from[0])).reduce((a, n) => a + n.data.length, 0) : 0;
      const parts = cut(text).map(([s, e]) => ({ s: s + off, e: e + off, say: speak(text.slice(s, e)) })).filter((x) => /[\p{L}\p{N}]/u.test(x.say));
      parts.forEach((x, i) => {
        if (!i && before) x.say = before + x.say;
        if (i === parts.length - 1 && !/[.!?:]["”')]*$/.test(x.say)) x.say += ".";
        items.push({ ...x, el, gap: i === parts.length - 1 ? gap : 0.18 });
      });
    };
    const BLOCK = "p, ul, ol, pre, table, blockquote, details, figure, div, h1, h2, h3, h4, h5, h6";
    const walk = (el) => {
      if (el.matches(NOT_TEXT) || el.hidden) return;
      const t = el.tagName;
      if (/^H[1-6]$/.test(t)) return add(el, 0.6);
      if (t === "P") return el.querySelector("figure") ? [...el.children].forEach(walk) : add(el, 0.45);
      if (t === "PRE") return void items.push({ el, say: CODE[nCode++ % CODE.length], gap: 1.2 });
      if (t === "FIGURE") return void items.push({ el, say: PICTURE[nPic++ % PICTURE.length], gap: 1.5 });
      if (t === "SUMMARY") {
        if (/^(show |see )?(the )?(answers?|solution|hint)\.?$/i.test(el.textContent.trim())) return void items.push({ el, say: "Think about it for a moment. Now, here is the answer.", gap: 0.4, wait: 1.5 });
        return add(el, 0.5);
      }
      if (t === "LI") {
        const kids = [...el.children].filter((c) => c.matches(BLOCK));
        const own = nodesOf(el).filter((n) => !kids.some((k) => k.contains(n)));
        const n = el.parentElement.tagName === "OL" ? `${[...el.parentElement.children].indexOf(el) + (el.parentElement.start || 1)}. ` : "";
        if (own.some((x) => x.data.trim())) add(el, 0.3, { before: n, from: own });
        return kids.forEach(walk);
      }
      if (t === "TABLE") {
        const heads = [...el.querySelectorAll("thead th")].map((h) => h.textContent.trim());
        return el.querySelectorAll("tbody tr").forEach((tr) => {
          const cells = [...tr.cells], lead = (i) => (i && cells.length > 2 && heads[i] ? speak(heads[i]) + ": " : "");
          // A short row is one sentence ("Event: a fact"), a long one is read cell by cell
          const row = cells.map((c, i) => [lead(i), speak(c.textContent)]).filter(([, t]) => /[\p{L}\p{N}]/u.test(t));
          const say = row.map(([a, t]) => a + t.replace(/\.$/, "")).join(cells.length > 2 ? ". " : ": ") + ".";
          if (say.length <= MAX) return void (row.length && items.push({ el: tr, say, gap: 0.5 }));
          cells.forEach((c, i) => add(c, i === cells.length - 1 ? 0.5 : 0.15, { before: lead(i) }));
        });
      }
      if (el.children.length && [...el.children].some((c) => c.matches(BLOCK + ", li, summary"))) return [...el.children].forEach(walk);
      if (el.textContent.trim()) add(el, 0.4);
    };
    pane.querySelectorAll(".note-head h1, .note-head .lead").forEach((e) => add(e, 0.7));
    let skip = false;
    [...pane.querySelector(".prose").children].forEach((e) => {
      if (e.tagName === "H2") skip = /^(sources|references)$/i.test(e.textContent.trim());
      if (!skip) walk(e);
    });
    return items;
  };
  const rangeOf = (it) => {
    const r = document.createRange();
    if (it.s == null) { r.selectNodeContents(it.el); return r; }
    let at = 0, open = false;
    for (const n of nodesOf(it.el)) {
      const len = n.data.length;
      if (!open && it.s < at + len) { r.setStart(n, it.s - at); open = true; }
      if (open && it.e <= at + len) { r.setEnd(n, it.e - at); return r; }
      at += len;
    }
    r.selectNodeContents(it.el); return r;
  };

  /* ---------- 3. Highlight and keep it in view ---------- */
  let lit = null, hold = 0;                         // hold: you scrolled, so leave the page alone until then
  ["wheel", "touchmove"].forEach((ev) => detail.addEventListener(ev, () => { hold = Date.now() + 5000; }, { passive: true }));
  const unlight = () => { if (window.CSS && CSS.highlights) CSS.highlights.delete("reading"); if (lit) lit.classList.remove("reading-now"); lit = null; };
  const light = (it, force) => {
    unlight();
    for (let d = it.el.closest("details"); d; d = d.parentElement.closest("details")) if (it.el.tagName !== "SUMMARY" || d !== it.el.parentElement) d.open = true;
    const r = rangeOf(it);
    if ((it.s != null || it.el.tagName === "TR") && window.CSS && CSS.highlights) CSS.highlights.set("reading", new Highlight(r));
    else { lit = it.el; lit.classList.add("reading-now"); }
    if (!force && Date.now() < hold) return;
    const b = r.getBoundingClientRect(), box = detail.getBoundingClientRect();
    // The lowest line that is comfortable to read, and not hidden behind the player
    const pl = player.getBoundingClientRect(), mid = box.top + box.height * 0.45;
    const low = Math.min(box.top + box.height * 0.68, pl.top > mid && pl.left < b.right ? pl.top - 12 : Infinity);
    if (b.top < box.top + 90 || b.bottom > low)
      detail.scrollBy({ top: b.top - box.top - box.height * 0.28, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };

  /* ---------- 4. Voices ---------- */
  const NATURAL = [["af_heart", "Heart · woman, US (best)"], ["af_bella", "Bella · woman, US"], ["bf_emma", "Emma · woman, UK"], ["am_michael", "Michael · man, US"], ["am_fenrir", "Fenrir · man, US"], ["bm_george", "George · man, UK"]];
  const synth = window.speechSynthesis;
  const FUN = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|ralph|kathy|eddy|flo\b|grandma|grandpa|reed|rocko|sandy|shelley/i;
  const rank = (v) => (/natural|premium|siri/i.test(v.name) ? 0 : /enhanced|neural/i.test(v.name) ? 1 : /^google/i.test(v.name) ? 2 : /samantha|daniel|karen|rishi|aman|moira|ava|zoe/i.test(v.name) ? 3 : 4);
  const deviceVoices = () => (synth ? synth.getVoices().filter((v) => /^en/i.test(v.lang) && !FUN.test(v.name)).sort((a, b) => rank(a) - rank(b)).slice(0, 10) : []);
  let canNatural = false;
  const phone = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
  const checked = (async () => {
    if (phone || !navigator.gpu || !navigator.storage || !navigator.storage.getDirectory) return;
    try { canNatural = !!(await navigator.gpu.requestAdapter()); } catch (e) { /* no usable graphics chip */ }
  })();

  /* ---------- 5. Playing ---------- */
  const player = document.createElement("section");  // filled in part 6
  const audio = new Audio();
  audio.preservesPitch = true;
  let items = [], pane = null, i = 0, state = "stop";   // stop | play | pause
  let mode = "device", token = 0, gapT = 0;
  let worker = null, ready = false, loading = false, gen = 0, busy = false;
  const made = new Map();                          // item number -> audio url
  const forget = () => { made.forEach((u) => URL.revokeObjectURL(u)); made.clear(); gen++; busy = false; };

  const wav = (pcm, rate, gap) => {
    // Trim the model's own silence, then add the pause a person would make. A fifth of a second stays
    // before the first word: speakers and headphones swallow a sound that starts at once
    let a = 0, b = pcm.length;
    while (a < b && Math.abs(pcm[a]) < 0.008) a++;
    while (b > a && Math.abs(pcm[b - 1]) < 0.008) b--;
    a = Math.max(0, a - rate * 0.2 | 0); b = Math.min(pcm.length, b + rate * 0.08 | 0);
    const n = b - a + (Math.max(0.05, gap - 0.17) * rate | 0), buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    const str = (o, s) => [...s].forEach((c, k) => v.setUint8(o + k, c.charCodeAt(0)));
    str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, n * 2, true);
    for (let k = a; k < b; k++) v.setInt16(44 + (k - a) * 2, Math.max(-1, Math.min(1, pcm[k])) * 32767, true);
    return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
  };
  // Keep the next few sentences ready, so there is no wait between them
  const pump = () => {
    if (!ready || busy || mode !== "natural") return;
    for (const [k, u] of made) if (k < i - 6 || k > i + 12) { URL.revokeObjectURL(u); made.delete(k); }
    for (let k = i; k < Math.min(items.length, i + 6); k++) if (!made.has(k)) {
      busy = true; worker.postMessage({ type: "say", id: k, gen, text: items[k].say, voice: cfg.voice }); return;
    }
  };
  const startWorker = () => {
    if (worker) return;
    loading = true; prog = 0;
    worker = new Worker("voice-worker.js" + V, { type: "module" });
    const fail = (msg) => {
      worker.terminate(); worker = null; ready = loading = false; forget();
      useDevice(`${msg}. Using this device's own voice for now.`);
    };
    worker.onerror = () => fail("The natural voice could not start");
    worker.onmessage = ({ data: d }) => {
      if (d.type === "progress") { prog = d.p; draw(); }
      else if (d.type === "ready") { ready = true; loading = false; cfg.got = true; save(); note = ""; pump(); draw(); }
      else if (d.type === "error" && d.stage === "load") fail(d.message);
      else if (d.gen === gen) {
        busy = false;
        // One sentence that fails is skipped, not the whole page
        made.set(d.id, d.type === "audio" ? wav(d.audio, d.rate, items[d.id].gap) : wav(new Float32Array(1), 24000, 0.1));
        if (d.id === i && state === "play" && !early) sound();
        pump();
      }
    };
    worker.postMessage({ type: "load", voice: cfg.voice });
  };
  let prog = 0, note = "";
  const useDevice = (msg) => {
    mode = "device"; note = msg || "";
    if (state === "play") go(i); else draw();
  };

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
  const next = () => { if (i + 1 < items.length) go(i + 1); else { stop(); note = "End of the chapter."; draw(); } };
  const sound = () => {
    const u = made.get(i);
    if (!u) return draw();
    if (audio.src !== u) audio.src = u;
    audio.playbackRate = cfg.speed;
    audio.play().catch((e) => { if (e.name === "NotAllowedError") pause(); });
    draw();
  };
  audio.addEventListener("ended", () => { if (state === "play" && mode === "natural" && audio.src === made.get(i)) next(); });
  let utter = null, dud = 0;                       // utter is kept, or Chrome may drop it before it ends
  const go = (k) => {
    quiet();
    i = Math.max(0, Math.min(items.length - 1, k)); state = "play";
    const it = items[i], my = token;
    const begin = () => {
      if (my !== token) return;
      early = false;
      if (mode === "natural") { sound(); pump(); return; }
      utter = new SpeechSynthesisUtterance(it.say);
      const v = deviceVoices().find((x) => x.voiceURI === cfg.device) || deviceVoices()[0];
      if (v) { utter.voice = v; utter.lang = v.lang; }
      utter.rate = cfg.speed;
      const t0 = performance.now();
      utter.onend = utter.onerror = (e) => {
        if (my !== token) return;
        // "Finished" at once means nothing was spoken: stop, don't race through the page
        dud = performance.now() - t0 < 80 ? dud + 1 : 0;
        if (dud > 1) { dud = 0; pause(); note = "This voice isn't working here. Please choose another one."; return draw(); }
        if (e.type === "error" && e.error === "not-allowed") return pause();
        gapT = setTimeout(() => { if (my === token) next(); }, it.gap * 1000 / cfg.speed);
      };
      synth.speak(utter);
    };
    light(it); draw();
    // A device voice loses its first word when it starts right after being cut off
    const ms = Math.max(wake(), mode === "device" && performance.now() - cutAt < 200 ? 200 : 0) + (it.wait || 0) * 1000 / cfg.speed;
    if (!ms) return begin();
    early = true; if (mode === "natural") pump();
    gapT = setTimeout(begin, ms);
  };
  const pause = () => { if (state !== "play") return; state = "pause"; quiet(); sleep(); draw(); };
  const stop = () => { quiet(); sleep(); state = "stop"; unlight(); note = ""; draw(); };
  const onScreen = () => {
    if (detail.scrollTop < 150) return 0;
    const top = detail.getBoundingClientRect().top + 70;
    const k = items.findIndex((it) => { const b = rangeOf(it).getBoundingClientRect(); return b.height && b.bottom > top + 10; });
    return k < 0 ? 0 : k;
  };
  // The item where a selection starts; a sentence picked in the middle is split there. -1: not a part that is read
  let startAt = null;
  const seek = (sel) => {
    const at = [sel.startContainer, sel.startOffset];
    const k = items.findIndex((it) => { const r = rangeOf(it); return r.comparePoint(...at) <= 0 && !(r.endContainer === at[0] && r.endOffset === at[1]); });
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
    forget();
    return k + 1;
  };
  const play = () => {
    const p = detail.querySelector(".pane");
    if (!p || !p.querySelector(".prose > :not(.note-loading)")) return;
    note = "";
    if (p !== pane) { quiet(); forget(); pane = p; items = build(p); state = "stop"; }
    if (!items.length) return;
    if (mode === "natural" && !worker) startWorker();
    hold = 0;
    if (startAt) {
      quiet();
      const k = seek(startAt); startAt = null;
      if (k < 0) { stop(); note = "That part is not read aloud."; return draw(); }
      return go(k);
    }
    if (state === "pause") {
      if (mode === "natural" && audio.src === made.get(i) && !audio.ended) {
        // Go back half a second, so the word you paused on is heard again
        state = "play"; light(items[i]); pump(); draw();
        const my = token; audio.currentTime = Math.max(0, audio.currentTime - 0.5);
        gapT = setTimeout(() => { if (my === token) sound(); }, wake());
      } else go(i);
    } else go(onScreen());
  };
  const jump = (d) => { if (!items.length || state === "stop") return; hold = 0; const was = state; go(i + d); if (was === "pause") pause(); };

  /* ---------- 6. The floating player ---------- */
  const S = (d) => `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${d}</svg>`;
  const ICO = { play: S('<path d="M7 4.5v15l13-7.5z"/>'), pause: S('<path d="M6 4.5h4.2v15H6zM13.8 4.5H18v15h-4.2z"/>'), stop: S('<rect x="5.5" y="5.5" width="13" height="13" rx="2"/>'), back: S('<path d="M11.5 5v14L2.5 12zM21.5 5v14l-9-7z"/>'), fwd: S('<path d="M12.5 5v14l9-7zM2.5 5v14l9-7z"/>') };
  const box = player;
  box.className = "player"; box.hidden = true; box.setAttribute("aria-label", "Listen to this chapter");
  box.innerHTML = `
    <header title="Drag to move"><i class="pl-grip" aria-hidden="true"></i><span class="pl-msg" role="status"></span><span class="pl-seg" role="group" aria-label="Where the player sits"><button type="button" data-p="float" title="Float: drag it anywhere">Float</button><button type="button" data-p="pin" title="Pin: fixed at the bottom of the page">📌 Pin</button></span><button type="button" data-p="close" aria-label="Close the player" title="Close">✕</button></header>
    <div class="pl-bar"><span></span></div>
    <div class="pl-get" hidden><p><b>Want a voice that sounds like a real person?</b> It is a free, one-time download of 326 MB and stays on this computer.</p>
      <div><button type="button" data-p="get" class="pl-pri">Get the natural voice</button><button type="button" data-p="basic">Use the basic voice</button></div></div>
    <div class="pl-main"><div class="pl-btns">
      <button type="button" data-p="back" aria-label="Rewind one sentence" title="Rewind one sentence">${ICO.back}</button>
      <button type="button" data-p="play" class="pl-pri"></button>
      <button type="button" data-p="stop" aria-label="Stop" title="Stop">${ICO.stop}</button>
      <button type="button" data-p="fwd" aria-label="Forward one sentence" title="Forward one sentence">${ICO.fwd}</button></div>
      <div class="pl-opts"><select data-s="speed" aria-label="Reading speed">${[0.75, 0.85, 1, 1.15, 1.3, 1.5, 1.75, 2].map((n) => `<option value="${n}">${n}×</option>`).join("")}</select><select data-s="voice" aria-label="Voice"></select></div></div>`;
  document.body.append(box);
  const $ = (s) => box.querySelector(s);
  const draw = () => {
    const on = state === "play", waiting = on && mode === "natural" && !made.has(i);
    const b = $('[data-p="play"]'), want = on ? "pause" : "play";
    if (b.dataset.i !== want) { b.dataset.i = want; b.innerHTML = ICO[want]; b.title = on ? "Pause" : "Play"; b.setAttribute("aria-label", b.title); }
    const asking = canNatural && !cfg.asked;
    $(".pl-get").hidden = !asking; $(".pl-main").hidden = asking;
    $('[data-p="stop"]').disabled = $('[data-p="back"]').disabled = $('[data-p="fwd"]').disabled = state === "stop";
    const msg = note || (loading ? (prog < 1 && !cfg.got ? `Downloading the voice… ${Math.round(prog * 100)}%` : "Getting the voice ready…") : waiting ? "One moment…" : state === "stop" ? "Listen to this chapter" : `${on ? "Reading" : "Paused"} · ${i + 1} of ${items.length}`);
    if ($(".pl-msg").textContent !== msg) $(".pl-msg").textContent = msg;
    $(".pl-bar span").style.width = `${loading ? prog * 100 : state === "stop" || !items.length ? 0 : ((i + 1) / items.length) * 100}%`;
    document.querySelectorAll(".listen-btn").forEach((l) => l.classList.toggle("on", on));
    if (navigator.mediaSession) navigator.mediaSession.playbackState = on ? "playing" : state === "pause" ? "paused" : "none";
  };
  const fillVoices = () => {
    const dev = deviceVoices(), opt = (v, l) => { const o = document.createElement("option"); o.value = v; o.textContent = l; return o; };
    const sel = $('[data-s="voice"]'); sel.textContent = "";
    const group = (l, os) => { if (!os.length) return; const g = document.createElement("optgroup"); g.label = l; g.append(...os); sel.append(g); };
    if (canNatural) group("Natural voices", NATURAL.map(([v, l]) => opt("n:" + v, l)));
    group("Voices on this device", dev.map((v) => opt("d:" + v.voiceURI, v.name)));
    sel.value = mode === "natural" ? "n:" + cfg.voice : "d:" + (dev.some((v) => v.voiceURI === cfg.device) ? cfg.device : (dev[0] || {}).voiceURI);
  };
  // Pinned: a bar along the bottom that takes its own space. Floating: stay inside the window, wherever it was dragged
  const place = (x, y) => {
    box.classList.toggle("pinned", !!cfg.pin);
    $('[data-p="pin"]').setAttribute("aria-pressed", !!cfg.pin); $('[data-p="float"]').setAttribute("aria-pressed", !cfg.pin);
    $("header").title = cfg.pin ? "" : "Drag to move";
    document.body.style.setProperty("--pl-h", cfg.pin && !box.hidden ? box.offsetHeight + "px" : "0px");
    if (cfg.pin) { box.style.left = box.style.top = ""; return; }
    const w = box.offsetWidth, h = box.offsetHeight;
    if (x == null) { x = innerWidth - w - 22; y = innerHeight - h - 84; }
    box.style.left = Math.max(8, Math.min(innerWidth - w - 8, x)) + "px";
    box.style.top = Math.max(8, Math.min(innerHeight - h - 8, y)) + "px";
  };
  // A longer message can make the pinned bar taller
  if (window.ResizeObserver) new ResizeObserver(() => { if (cfg.pin) place(); }).observe(box);
  const head = $("header");
  head.addEventListener("pointerdown", (e) => {
    if (cfg.pin || e.target.closest("button")) return;
    const r = box.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    head.setPointerCapture(e.pointerId); box.classList.add("drag");
    const move = (m) => { cfg.x = m.clientX - dx; cfg.y = m.clientY - dy; place(cfg.x, cfg.y); };
    const up = () => { head.removeEventListener("pointermove", move); box.classList.remove("drag"); save(); };
    head.addEventListener("pointermove", move);
    head.addEventListener("lostpointercapture", up, { once: true });
  });
  addEventListener("resize", () => { if (!box.hidden) place(cfg.x, cfg.y); });

  // Safari only lets a page play sound later if it was started inside a click
  let unlocked = false;
  const unlock = () => { if (unlocked) return; unlocked = true; audio.src = wav(new Float32Array(1), 24000, 0.05); audio.play().catch(() => {}); };
  const pick = (v) => {
    const was = state;
    quiet(); forget(); note = "";
    if (v.startsWith("n:")) { mode = "natural"; cfg.voice = v.slice(2); cfg.mode = "natural"; startWorker(); } else { mode = "device"; cfg.device = v.slice(2); cfg.mode = "device"; }
    save();
    if (was === "play") go(i); else { if (was === "pause") state = "pause"; draw(); }
  };
  const open = async () => {
    await checked;
    box.hidden = false; fillVoices(); draw(); place(cfg.x, cfg.y);
    if (!canNatural || cfg.asked) play();
  };
  const from = (range) => { unlock(); startAt = range; open(); };
  const close = () => { stop(); startAt = null; box.hidden = true; place(cfg.x, cfg.y); };
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-p]"); if (!b) return;
    unlock();
    const p = b.dataset.p;
    if (p === "play") state === "play" ? pause() : play();
    else if (p === "stop") stop();
    else if (p === "back") jump(-1);
    else if (p === "fwd") jump(1);
    else if (p === "close") close();
    else if (p === "pin" || p === "float") { cfg.pin = p === "pin"; save(); place(cfg.x, cfg.y); }
    else { cfg.asked = true; mode = cfg.mode = p === "get" ? "natural" : "device"; save(); fillVoices(); play(); draw(); place(cfg.x, cfg.y); }
  });
  $('[data-s="speed"]').addEventListener("change", (e) => { cfg.speed = +e.target.value; save(); audio.playbackRate = cfg.speed; if (state === "play" && mode === "device") go(i); });
  $('[data-s="voice"]').addEventListener("change", (e) => pick(e.target.value));
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".listen-btn")) return;
    unlock();
    if (!box.hidden && state === "play") pause(); else open();
  });
  // Leaving the page stops the reading
  new MutationObserver(() => { if (pane && !pane.isConnected) { stop(); forget(); pane = null; items = []; draw(); } }).observe(detail, { childList: true });
  if (synth) synth.addEventListener?.("voiceschanged", () => { if (!box.hidden) fillVoices(); });
  addEventListener("pagehide", () => synth && synth.cancel());
  if (navigator.mediaSession) [["play", () => play()], ["pause", pause], ["stop", stop], ["previoustrack", () => jump(-1)], ["nexttrack", () => jump(1)]].forEach(([a, f]) => { try { navigator.mediaSession.setActionHandler(a, f); } catch (e) { /* not supported */ } });

  cfg.speed = cfg.speed || 1;
  cfg.voice = NATURAL.some(([v]) => v === cfg.voice) ? cfg.voice : "af_heart";
  $('[data-s="speed"]').value = cfg.speed;
  checked.then(() => { if (canNatural && cfg.mode === "natural") mode = "natural"; });
  window.LabReader = { from, build, speak };       // from: used by the text selection bar; the rest: checks from the console
})();
