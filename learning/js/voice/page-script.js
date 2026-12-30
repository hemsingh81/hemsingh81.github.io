/* The open page → a list of sentences to say, with who says them */
import { shared } from "lab/voice-state";
import { cfg } from "lab/voice-settings";
import { tidy, join, run, speak, teacher, LABELS, heading } from "lab/speech-text";
import { cue, setTones } from "lab/tones";
import { student, opening } from "lab/conversation";
import { keywords } from "lab/keywords";
import { both, phrases, inEnglish } from "lab/hinglish";
import { LabStudy } from "lab/lesson-page";

/* ---------- 2. The page → a list of things to say ----------
   Each item: { say, gap: silence after it (seconds), el, s, e: where it sits in el's text (none = all of el) } */
const NOT_TEXT = "button, svg, .learn-first, .stage, .cw, .cw-lit, .py-run, .shot-by, .shot-cover, .sec-ask, .mermaid, .fig-bar, script, style, .pick-msg, .mode-bar, .skipped, .spoil[hidden], details.ending:not([open]), .story-mode .prose > .long-only, .prose > .st-off";
export const nodesOf = (el) => {
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.parentElement.closest(NOT_TEXT) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  const out = []; while (w.nextNode()) out.push(w.currentNode); return out;
};
const MAX = 220;                                 // characters in one breath; the model rushes through longer ones
const seg = window.Intl && Intl.Segmenter ? new Intl.Segmenter("en", { granularity: "sentence" }) : null;
const cut = (text) => {
  let parts = seg ? [...seg.segment(text)].map((x) => [x.index, x.index + x.segment.length]) : [[0, text.length]];
  // "the .NET handler" is not two sentences: a new one starts after a space
  parts = parts.reduce((a, p) => { const l = a[a.length - 1]; if (l && !/\s/.test(text[p[0] - 1]) && !/["”']/.test(text[p[0] - 1])) l[1] = p[1]; else a.push(p); return a; }, []);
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
// Heading → its explanation. js/app/highlights.js loads the texts and leaves them on .prose as { key: text }.
// "pre:key" is the spoken intro: what you are going to learn. It is only heard, never shown
// A drawing made of text: boxes, lines and arrows, not code
export const isDrawing = (pre) => { const c = pre.querySelector("code"), l = ((c && c.className.match(/language-(\S+)/)) || [])[1] || "", t = pre.textContent; return /^(text|txt|plaintext|)$/.test(l) && /\+--|[┌┐│]|--+>|={3,}>/.test(t) && !/[;{]\s*$|├──/m.test(t); };
export const explains = (pane, pre = "") => {
  const map = new Map(), prose = pane.querySelector(".prose"), seen = {};
  if (prose && prose.why) prose.querySelectorAll("h2, h3").forEach((h) => {
    const n = seen[h.id] = (seen[h.id] || 0) + 1, key = h.id.replace(/^h-/, "") + (n > 1 ? "~" + n : ""), t = prose.why[pre + key];
    if (t) { map.set(h, t); h.topic = key; }
  });
  return map;
};
// Diagrams, tables and lists have their own texts (explain/<page>.blocks.json, on .prose as .talk):
// b = said before it, s = { n: said after row or point n }, a = said after it. Counted as in blocks.py
const letters = (t) => t.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 14);
export const talks = (pane) => {
  const map = new Map(), prose = pane.querySelector(".prose"), seen = {}; let key = "top", n = {};
  if (prose && prose.talk) prose.querySelectorAll("h2, h3, .figure, table, ul, ol, pre").forEach((el) => {
    if (/^H/.test(el.tagName)) { const k = el.id.replace(/^h-/, ""); seen[k] = (seen[k] || 0) + 1; key = k + (seen[k] > 1 ? "~" + seen[k] : ""); n = {}; return; }
    if (el.parentElement.closest("li, table, .toc") || (el.matches(".figure") && !el.querySelector(".mermaid")) || (el.matches("pre") && !isDrawing(el))) return;
    const type = el.tagName === "TABLE" ? "tab" : el.tagName === "DIV" ? "fig" : el.tagName === "PRE" ? "draw" : "list";
    n[type] = (n[type] || 0) + 1;
    const id = `${type}:${key}:${n[type]}`, t = prose.talk[id], one = type === "list" ? el.querySelector("li") : type === "tab" ? el.querySelector("tbody td") : null;
    // The page was changed after the text was written: better no explanation than a wrong one
    if (t && (!one || letters(one.textContent) === t.t)) map.set(el, { ...t, id, type: type === "draw" ? "fig" : type });
  });
  return map;
};
const EXAMPLE = /^(for example|for instance|here's (an|one|another) example|let's take|take an example|now, another example|one more example)|^(अब )?(एक|दूसरा) (और )?example|^example के लिए|^अब (एक|इसी बात को एक) (real|practical|software)|^(इसे|इस बात को) एक .*example से|^मान लीजिए|^जैसे,? /i;        // everyday scenes don't point at a picture
// A teacher waits after a question, so that you can think
export const talk = (el, text, { gap = 0.5, think = 1.3, ...more } = {}) => {
  const list = [];
  text.split("\n").forEach((p) => p.split(/(?<=\?)\s+/).flatMap((q) => cut(q).map(([s, e]) => q.slice(s, e))).forEach((raw, k, all) => {
    const say = tidy(speak(raw)), end = k === all.length - 1, hi = /[\u0900-\u097F]/.test(raw);
    if (say) list.push({ el, say, raw, eg: EXAMPLE.test(p), gap: /\?\s*$/.test(raw) ? think : end ? (hi ? 0.7 : 0.5) : hi ? 0.28 : 0.18, ex: true, top: !k, ...more });
  }));
  if (list.length) list[list.length - 1].gap = Math.max(gap, list[list.length - 1].gap);
  return list;
};
// area: what is explained, the whole topic or one block; it gets a tinted background. move: go to its start
export const TOPIC = { area: "topic", move: true };
export const explanation = (el, text, first, more = TOPIC) => [{ el, say: first, gap: 0.3, ex: true, top: true, brk: true, ...more }, ...talk(el, text, { gap: 0.9, ...more })];
// One explanation, asked for with the bulb or by voice: a topic (h) or a block with its texts (b), in the chosen languages
export const oneOnly = (pane, h, first) => {
  const prose = pane.querySelector(".prose"), b = talks(pane).get(h), en = b ? `${b.b}\n${b.a}` : explains(pane).get(h), H = prose.hi, x = H && (b ? H.talk[b.id] : H.why[h.topic]), more = b ? { see: true, area: "block", fig: b.type === "fig" } : TOPIC;
  return en ? both(prose, b ? x && `${x.b}\n${x.a}` : x, () => explanation(h, en, first, more), (t) => explanation(h, t, phrases().lead(), more)) : [];
};
// The whole chapter once more, in short ("recap:page", made by the chapter-recap skill). Only heard: the page shows just a button for it
const RECAPS = ["Before you go, let's look back at the whole chapter. It takes about two minutes.", "Now, a quick recap. Sit back and listen, and I'll go through the whole chapter once more.", "Let's put it all together. Here's the whole chapter again, in short.", "One last thing. Let me tell you the whole chapter again, in a few words."];
export const recap = (p) => {
  const el = p.querySelector(".recap-box"), prose = p.querySelector(".prose"), text = el && prose.why["recap:page"]; if (!text) return [];
  const whole = (say, t) => [{ el, say, gap: 0.6, ex: true, top: true, brk: true }, ...talk(el, t, { gap: 1, think: 2.8 })];
  const list = both(prose, prose.hi && prose.hi.why["recap:page"], () => whole(RECAPS[text.length % RECAPS.length], text), (t) => whole(phrases().recap(), t));
  return list.map((x) => ({ ...x, part: "Quick recap", tone: cue(x.say) || "w", force: 0.5 }));
};
const intro = (el, text) => talk(el, text, { gap: 0.8, pre: true, area: "topic" });
// Who speaks? In a story, words in quotation marks get the voice of the person who says them.
// cast: name → "w3" or "m1", a woman's or a man's voice and its number (explain/cast.json, made by the voice-tone skill)
shared.cast = {};
const SAYS = "(?:says|asks|said|asked|whispers|writes|answers|shouts|adds|laughs|calls|reads|replies|explains|repeats|murmurs|sighs|wrote|answered|begins|admits|agrees|suggests|offers|thinks)";
const AFTER = new RegExp(`^\\s*(?:${SAYS}\\s+(?:(?:the|an?|his|her|Dr)\\s+)?(\\p{L}+)|(?:the\\s+)?(\\p{L}+)\\s+${SAYS}\\b)`, "u"), BEFORE = new RegExp(`(\\p{L}+)\\s+${SAYS}(?:\\s+[\\p{L}]+){0,4}[,:]?\\s*$`, "u");
const lastOf = {};
const speech = (text) => {
  const out = []; let who = null, m, told = 0;
  if (cfg.people === false) return out;
  // "He says" means the man that the story named last: "John closes his eyes. '…,' he says."
  const names = (s) => { for (const x of s.matchAll(/(?:^|[.!?"”]\s+)(?:The\s+)?(\p{L}+)/gu)) { const n = x[1].toLowerCase(); if (shared.cast[n]) lastOf[shared.cast[n][0]] = n; } };
  if (!text.includes('"')) { names(text); return out; }
  const re = /"[^"]{4,}"/g;
  const known = (n) => { if (!n) return null; n = n.toLowerCase(); if (n === "he" || n === "she") return lastOf[n === "he" ? "m" : "w"] || null; return shared.cast[n] ? n : null; };
  while ((m = re.exec(text))) {
    names(text.slice(told, m.index)); told = m.index + m[0].length;
    if (!/[.,!?…:]"$/.test(m[0])) continue;                          // only a word in quotation marks, not speech
    const end = m.index + m[0].length, a = text.slice(end, end + 70).match(AFTER), b = text.slice(Math.max(0, m.index - 70), m.index).match(BEFORE);
    who = known(a && (a[1] || a[2])) || known(b && b[1]) || who;
    if (!who) continue;
    lastOf[shared.cast[who][0]] = who; out.push([m.index, end, who]);
  }
  names(text.slice(told));
  return out;
};
// A chat of the team in a story: one message after the other, each in its own voice
const LEADS = ["Let's read what the team writes.", "And this is the chat of the team.", "Here's what they write to each other."];
const chat = (el, nth) => {
  const text = nodesOf(el).map((n) => n.data).join(""), msgs = []; let at = 0;
  text.split("\n").forEach((l) => {
    const m = l.match(/^([a-z][\w.-]*)(\s+\d{1,2}:\d\d\s+)(\S.*)$/), last = msgs[msgs.length - 1];
    if (m) msgs.push({ who: m[1].split(".")[0].toLowerCase(), n: [at, at + m[1].length], s: at + m[1].length + m[2].length, e: at + l.length });
    else if (last && last.e === at - 1 && /^\s{6,}\S/.test(l)) last.e = at + l.length;
    at += l.length + 1;
  });
  if (msgs.length < 4) return null;
  const met = new Set(), out = [{ el, say: LEADS[nth % LEADS.length], gap: 0.6, solo: true }];
  msgs.forEach((x) => {
    const say = tidy(speak(text.slice(x.s, x.e).replace(/\s+/g, " ").trim()));
    if (!/[\p{L}\p{N}]/u.test(say)) return;
    if (!met.has(x.who)) out.push({ el, s: x.n[0], e: x.n[1], say: x.who[0].toUpperCase() + x.who.slice(1) + ".", gap: 0.15, top: true });
    met.add(x.who);
    out.push({ el, s: x.s, e: x.e, say: /[.!?]$/.test(say) ? say : say + ".", gap: 0.4, top: true, who: x.who });
  });
  return out;
};
// The explanation of a block of code. The lines are lit while they are explained (js/app/code-walk.js)
export const codeTalk = (el) => {
  const w = el.walk, on = (text, code, more) => talk(el, text, { gap: 0.7, see: true, area: "block", code, lab: "the code", ...more });
  return [...w.steps.flatMap((s, k) => on(s.t, k, s.q ? { think: 3.5, gap: 3.5 } : {})), ...(w.d.q ? on(w.d.q[1], w.steps.length - 1, { told: true }) : [])];
};
export const build = (pane) => {
  const items = [], T = teacher(), W = keywords(pane, talk); let section = "", nList = 0, nChat = 0; lastOf.w = lastOf.m = null;
  const add = (el, gap, { before = "", from = null, as = null, brk = false } = {}) => {
    const text = (from || nodesOf(el)).map((n) => n.data).join("");
    const off = from && from.length ? nodesOf(el).slice(0, nodesOf(el).indexOf(from[0])).reduce((a, n) => a + n.data.length, 0) : 0;
    let from0 = 0; const ranges = [], piece = (s, e, who) => { if (e > s) cut(text.slice(s, e)).forEach(([a, b]) => ranges.push([a + s, b + s, who])); };
    speech(text).forEach(([s, e, who]) => { piece(from0, s); piece(s, e, who); from0 = e; }); piece(from0, text.length);
    const parts = ranges.map(([s, e, who]) => ({ s: s + off, e: e + off, who, say: speak(text.slice(s, e)) })).filter((x) => /[\p{L}\p{N}]/u.test(x.say));
    parts.forEach((x, i) => {
      if (!i) { x.say = as ? as(x.say) : run(LABELS, x.say); x.top = true; x.brk = brk; }
      if (!i && before) x.say = join(before, x.say);
      if (i === parts.length - 1 && !/[.!?:]["”')]*$/.test(x.say)) x.say = x.say.replace(/[,;]$/, "") + ".";
      items.push({ ...x, el, gap: i === parts.length - 1 ? gap : 0.18 });
      if (x.who) return;
      W.seek(text.slice(x.s - off, x.e - off), el, x.s);
      if (/[.!?:]["”')]*$/.test(x.say) || i === parts.length - 1) W.tell(items);
    });
    W.drop();
  };
  // What a person says before each point of a list. Every second short list, or it gets tiring
  const lead = (li) => {
    const ul = li.parentElement, all = [...ul.children].filter((c) => c.tagName === "LI"), k = all.indexOf(li), n = all.length, last = k === n - 1;
    if (section === "learning objectives") return (last ? "And you'll be able to" : T.goal()) + " ";
    if (ul.tagName === "OL") return n <= 5 && (ul.start || 1) === 1 ? ["First, ", "Second, ", "Third, ", "Fourth, ", "And fifth, "][k] : `Number ${k + (ul.start || 1)}. `;
    if (!k) nList++;
    if (n < 3 || n > 6 || nList % 2 || ul.parentElement.closest("li") || /^\s*(first|then|next|finally|and|step|q?\d|\()/i.test(li.textContent)) return "";
    return last ? "And finally, " : k ? (k % 2 ? "Then, " : "") : "First, ";
  };
  // The hidden explanation of a topic (explain/<page>.json) comes when the topic is finished:
  // at the next heading of the same level, or the next heading with an explanation of its own
  const prose = pane.querySelector(".prose"), HI = (prose && prose.hi) || { why: {}, talk: {} }, HT = phrases(), two = (text, en, hi) => both(prose, text, en, hi);
  const why = explains(pane), pre = explains(pane, "pre:"), chats = explains(pane, "chat:"), S = student(); let due = null, past = null;      // past: the topic that has just ended. "Keep me awake" asks about it here, before the next one starts (awake.js)
  const flush = (h) => {
    if (!due || (h && !why.has(h) && +h.tagName[1] > +due.tagName[1])) return;
    const more = chats.has(due);
    // With a written talk the student speaks after the explanation, without one inside it
    const h1 = due, chatHi = HI.why["chat:" + h1.topic];
    items.push(...two(HI.why[h1.topic], () => [...(more ? explanation(h1, why.get(h1), T.explain()) : S.topic(h1, why.get(h1), T.explain(), talk, TOPIC)), ...(more ? S.chat(h1, chats.get(h1), talk, TOPIC) : [])],
      (t) => [...explanation(h1, t, HT.lead()), ...(chatHi ? S.chat(h1, chatHi, talk, TOPIC) : [])]));
    past = due; due = null;
  };
  // The same for a diagram, a table or a list: a few words before it, a stop on the way, an example after it
  const blk = talks(pane), LAB = { fig: "the diagram", tab: "the table", list: "the list" };
  const before = (el, b) => {
    if (!b) return; const more = { see: true, area: "block", lab: LAB[b.type], fig: b.type === "fig", names: b.p, not: b.x }, ask = S.block(el, b.type, more), en = inEnglish(prose);
    items.push(...two((HI.talk[b.id] || {}).b, () => [...ask, ...talk(el, b.b, { gap: 0.6, ...more })], (t) => [...(en ? [] : ask.map((x) => ({ ...x, say: HT[b.type]() }))), ...talk(el, t, { gap: 0.6, ...more })]));
  };
  const during = (el, b, n) => {
    if (!b || !b.s || !b.s[n]) return;
    const more = { area: "block", lab: LAB[b.type] }, stop = (t, on) => [...talk(el, t, { gap: 0.6, think: 2.2, ...more }), ...(on ? [{ el, say: on, gap: 0.4, ex: true, ...more }] : [])];
    items.push(...two(((HI.talk[b.id] || {}).s || {})[n], () => stop(b.s[n], T.on()), (t) => stop(t, HT.on())));
  };
  const after = (el, b) => { if (!b) return; const say = (t) => talk(el, t, { gap: 0.8, think: 1.6, see: b.type === "fig", area: "block", move: b.type !== "fig", lab: LAB[b.type], fig: b.type === "fig", names: b.p, not: b.x }); items.push(...two((HI.talk[b.id] || {}).a, () => say(b.a), say)); items[items.length - 1].blk = b.id; };
  // A guess or a decision: wait until the listener has chosen
  const yours = (el) => { if (el.matches(".pick:not(.done)")) items.push({ el, say: el.dataset.kind === "guess" ? "What's your guess? Choose one now." : "What would you do? Choose one now, before we go on.", gap: 5, solo: true }); };
  // A scene of the story (js/app/scenes.js): the storyteller and the people, each with their own voice
  const act = (el) => {
    const at = items.length, a = el.act, dark = /^\S+ night/.test(a.head);
    if (a.n) items.push({ el: el.querySelector("header b"), say: `${["Back to our story.", "And now, the story goes on.", "Let's see what happens there."][a.n % 3]} ${/[.!?]$/.test(a.title) ? a.title : a.title + "."}`, gap: 0.7, ex: true, top: true, brk: true, act: 0 });
    a.lines.forEach((l, k) => { const p = el.querySelector(`[data-k="${k}"] span`), name = l.by.replace(/^Dr /, "").toLowerCase(), who = l.by && cfg.people !== false && shared.cast[name] ? name : null; items.push(...talk(p, l.t, { gap: /[?!]$/.test(l.t) ? 0.7 : 0.45, think: 0.8, act: k, brk: !k, force: 0.6, tone: l.by ? (/!$/.test(l.t) ? "l" : /\?$/.test(l.t) ? "q" : "") : dark ? "t" : "w", ...(who ? { who, ex: false } : {}) })); });
    if (items.length) items[items.length - 1].gap = 1.3; if (items[at]) { items[at].past = past; past = null; }
  };
  const BLOCK = "p, ul, ol, pre, table, blockquote, details, figure, div, h1, h2, h3, h4, h5, h6";
  const walk = (el) => {
    if (el.matches(NOT_TEXT) || el.hidden) return;
    const t = el.tagName;
    if (/^H[1-6]$/.test(t)) { flush(el); lastOf.w = lastOf.m = null; }
    if (why.has(el)) due = el;
    if (/^H[1-6]$/.test(t)) {
      const at = items.length; add(el, 0.65, { brk: true, as: (x) => heading(x, t === "H2", T) }); if (items[at]) items[at].past = past; past = null;
      const sc = el.nextElementSibling; if (sc && sc.matches(".act") && !sc.act.before) act(sc);      // first the trouble of the people, then the topic
      if (pre.has(el)) items.push(...two(HI.why["pre:" + el.topic], () => intro(el, pre.get(el)), (t) => intro(el, t)));
      return;
    }
    if ((t === "P" && !el.closest("li, blockquote")) || t === "BLOCKQUOTE") S.label(el, items);
    if (t === "P") return el.querySelector("figure") ? [...el.children].forEach(walk) : add(el, 0.45);
    if (el.matches(".act")) { if (el.act.before) { flush(); act(el); } else if (!el.act.at) act(el); return; }      // a scene after a heading is played by the heading
    if (el.matches(".scr")) {                              // the real screen of a service (js/app/real-screens.js)
      const l = [...el.querySelectorAll(".scr-one")], n = l.length; if (!n || cfg.ex === false) return; const more = { see: true };
      l.forEach((o, j) => {
        const s = o.screen, first = n > 1 ? `Here are ${["", "", "two", "three", "four", "five", "six", "seven"][n] || n} real screens from the Azure portal. In the first one you see this. ${s.shows}` : `Here is a real screen from the Azure portal. ${s.shows}`;
        items.push(...talk(o, j ? `${j === n - 1 ? "And the last screen." : ["The next screen.", "Now another one."][j % 2]} ${s.shows}` : first, { gap: 0.8, ...more }));
        o.querySelectorAll("li").forEach((li, k) => items.push(...talk(li, `${["Look at", "Then", "And", "Also"][k] || ""} ${s.look[k].replace(" = ", ": ")}.`, { gap: k === s.look.length - 1 ? 1.2 : 0.5, ...more })));
      });
      if (items.length) items[items.length - 1].gap = 1; return;
    }
    if (t === "PRE") {
      const c = chat(el, nChat); if (c) { nChat++; return void items.push(...c); }
    }
    if (t === "PRE" && isDrawing(el)) {
      const b = blk.get(el); before(el, b);
      items.push({ el, say: T.picture(), gap: 1.6, solo: true, plain: !!b });
      return after(el, b);
    }
    if (t === "PRE") {
      items.push({ el, say: T.code(), gap: 1.2, solo: true, plain: !!el.walk }); if (el.walk) items.push(...codeTalk(el)); return;
    }
    if (t === "FIGURE" || el.matches(".figure")) {
      const b = blk.get(el);
      before(el, b); if (b) items[items.length - 1].gap = 1.8;
      items.push({ el, say: T.picture(), gap: 1.6, solo: true, plain: !!b });
      return after(el, b);
    }
    if ((t === "UL" || t === "OL") && blk.has(el)) {
      const b = blk.get(el);
      before(el, b); [...el.children].forEach((li, k) => { walk(li); during(li, b, k + 1); });
      after(el, b); return yours(el);
    }
    if (el.matches(".pick")) { [...el.children].forEach(walk); return yours(el); }
    if (t === "SUMMARY") {
      if (/^(show |see )?(the )?(answers?|solution|hint)\.?$/i.test(el.textContent.trim())) return void items.push({ el, say: T.answer(), gap: 0.4, wait: 0.6, top: true });
      return add(el, 0.5);
    }
    if (t === "LI") {
      const kids = [...el.children].filter((c) => c.matches(BLOCK));
      const own = nodesOf(el).filter((n) => !kids.some((k) => k.contains(n)));
      if (own.some((x) => x.data.trim())) add(el, 0.35, { before: lead(el), from: own });
      return kids.forEach(walk);
    }
    if (t === "TABLE") {
      const heads = [...el.querySelectorAll("thead th")].map((h) => h.textContent.trim());
      const words = heads.length === 2 && /^(word|term|name)s?$/i.test(heads[0]);
      const b = blk.get(el);
      before(el, b);
      if (!words && el.querySelectorAll("tbody tr").length > 2) items.push({ el: el.querySelector("thead tr") || el, say: T.table(), gap: 0.4, top: true, plain: !!b });
      el.querySelectorAll("tbody tr").forEach((tr, k) => { row(tr); during(tr, b, k + 1); });
      after(el, b);
      return;
      function row(tr) {
        const cells = [...tr.cells].filter((c) => !c.querySelector(".spoil[hidden]")), label = (i) => (i && cells.length > 2 && heads[i] ? speak(heads[i]) + ": " : "");
        // A short row is one sentence ("Event: a fact"), a long one is read cell by cell
        const line = cells.map((c, i) => [label(i), speak(c.textContent)]).filter(([, t]) => /[\p{L}\p{N}]/u.test(t));
        // "Producer. That's the app that sends the message."
        const def = words && line.length === 2 ? line[1][1] : "", whole = /^(an?|the) [\w-]+ (is|are|was|depends?|happens?|means?|does|doesn't|do|don't|can|can't|has|have|must|keeps?)(?=\s)/i.test(def);
        const say = def ? `${line[0][1]}. ${whole ? def : `${/^(an?|the)\b/i.test(def) ? "That's" : "That means"} ${join(" ", def).trim()}`}${/[.!?]$/.test(def) ? "" : "."}` : line.map(([a, t]) => a + t.replace(/\.$/, "")).join(cells.length > 2 ? ". " : ": ") + ".";
        if (cells[0] && /^(word|term|name|keyword)s?$/i.test(heads[0])) W.know(cells[0].textContent);       // this table explains the word itself
        if (say.length <= MAX) { if (line.length) items.push({ el: tr, say, gap: 0.5, top: true }); if (!words) { W.seek(tr.textContent, tr); W.tell(items); W.drop(); } return; }
        cells.forEach((c, i) => add(c, i === cells.length - 1 ? 0.5 : 0.15, { before: label(i) }));
      }
    }
    if (el.children.length && [...el.children].some((c) => c.matches(BLOCK + ", li, summary"))) return [...el.children].forEach(walk);
    if (el.textContent.trim()) add(el, 0.4);
  };
  const h1 = pane.querySelector(".note-head h1"), ld = pane.querySelector(".note-head .lead");
  const st = LabStudy.voice(pane);      // lessons: only the open lesson is read, then its question
  if (st) items.push(...opening(st.bar, st));
  if (h1 && !(st && st.k)) add(h1, 0.7, { as: (x) => {
    const m = x.match(/^(Chapter|Ch|Case|Module) (\d+)( answers)?,? (.+)$/i);
    return m ? `Hello, and welcome. This is ${m[1].replace(/^ch$/i, "chapter")} ${m[2]}${m[3] || ""}, and it's about ${join(" ", m[4]).trim()}` : join("Hello, and welcome. Today's topic is ", x);
  } });
  if (ld && !(st && st.k)) {
    add(ld, 0.8, { as: (x) => (/^(how|why|what)\b/i.test(x) ? join("Today you'll see ", x) : x) });
    for (let k = items.length - 1; k > 0; k--) if (/^(explained|written) (simply |here )?for /i.test(items[k].say)) items.splice(k, 1);
  }
  // Tell the plan first, and offer a rest in the middle
  const parts = [...pane.querySelectorAll(".prose > h2")].filter((h) => !h.matches(NOT_TEXT) && !/^(sources|references|learning objectives|in short)$/i.test(h.textContent.trim()));
  const teach = why.size || blk.size, half = teach && !st && parts.length > 5 ? parts[parts.length >> 1] : null;
  if (st) { if (!st.k) items.push({ el: ld || h1, say: `This chapter has ${st.n} short lessons, and this is the first one. At the end of each lesson I ask you one question, and you answer it aloud.`, gap: 0.8, ex: true, top: true }); }
  else if (teach && parts.length > 2 && items.length) items.push({ el: ld || h1, say: `There are ${parts.length} parts today, so we'll go slowly, one part at a time. If you want to think about something, just pause me.`, gap: 0.8, ex: true, top: true });
  let skip = false;
  [...pane.querySelector(".prose").children].forEach((e) => {
    if (e.tagName === "H2") { section = e.textContent.trim().toLowerCase(); W.rest(section); skip = /^(sources|references)$/.test(section); if (skip) flush(); }
    if (e === half) { flush(e); items.push({ el: e, say: "We're about halfway through now. If you're tired, take a short break here. Ready? Then let's go on.", gap: 0.8, ex: true, brk: true }); }
    if (!skip) walk(e);
  });
  flush();
  items.forEach((x) => { x.say = tidy(x.say); });
  setTones(pane, items);
  if (st) items.push({ el: st.card, say: st.kind === "say" ? "Okay, stop here for a moment. It's your turn to speak." : "Okay, stop here for a moment. I have a question for you.", gap: 0.5, wait: 0.4, tone: "l", force: 1, brk: true, top: true }, ...talk(st.card, st.ask, { gap: 0.5 }).map((x) => ({ ...x, ex: false, tone: "q", force: 1 })));
  if (st && st.k < st.n - 1) return items;
  items.push(...recap(pane));
  const end = pane.querySelector(".done-box");
  if (end) items.push({ el: end, say: "And that's the end of this chapter. Well done! " + (st ? "Press finish, and I'll see you in the next one." : "If it's clear to you, mark it as done, and I'll see you in the next one."), gap: 0.3, brk: true });
  return items;
};
export const rangeOf = (it) => {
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
