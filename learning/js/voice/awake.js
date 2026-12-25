/* "Keep me awake" (a trial, first only in the pages of TRIAL): every two or three minutes a short question that you answer aloud,
   and four small sounds: a new topic, the main point, a danger, your turn. The questions are written ahead
   (explain/awake/<page>.json): each stands before a sentence or a heading and asks about what was just said.
   player.js calls mark (while it prepares the page), due and ask (between two sentences) and sound (before a sentence) */
import { shared } from "lab/voice-state";
import { V, cfg, save } from "lab/voice-settings";
import { talk } from "lab/page-script";
import { play, aside } from "lab/player";

const TRIAL = ["arch-story"], EVERY = 80, AGAIN = 10 * 60e3;      // seconds of listening between two questions; the same question not twice in ten minutes
const slug = () => location.hash.slice(1).split("/")[0];
const here = () => TRIAL.includes(slug());
const on = () => !!cfg.awake && here();
const texts = new Map(), asked = new Map(); let heard = 0, busy = false, missed = 0;
const load = async () => {
  const s = slug(); if (!on() || texts.has(s)) return;
  texts.set(s, []); try { const r = await fetch(`explain/awake/${s}.json?v=${V}`); if (r.ok) texts.set(s, await r.json()); else texts.delete(s); } catch (e) { texts.delete(s); }
  if (s === slug() && texts.has(s)) shared.sync();                  // the player prepares the page again, now with the questions
};
const toggle = async (want) => { heard = missed = 0; cfg.awake = want == null ? !cfg.awake : want; save(); await load(); shared.sync(); return cfg.awake; };
shared.awakeHere = here; shared.toggleAwake = toggle;
addEventListener("hashchange", () => { heard = missed = 0; busy = false; hide(); load(); });
setInterval(() => { if (!busy && shared.playing()) heard++; }, 1000);

/* ---------- Sounds: soft, under one second, each with one meaning ---------- */
const NOTES = { topic: [[523, 0], [784, 0.14]], key: [[880, 0]], care: [[330, 0], [262, 0.18]], turn: [[587, 0], [740, 0.11], [988, 0.22]], up: [[523, 0], [659, 0.15], [784, 0.3], [1047, 0.45]] };
let ctx = null;
const sound = (k) => {
  if (cfg.sounds === false || !window.AudioContext) return;
  ctx = ctx || new AudioContext(); if (ctx.state === "suspended") ctx.resume().catch(() => {});
  NOTES[k].forEach(([hz, at]) => { const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + 0.03 + at; o.type = "sine"; o.frequency.value = hz; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.09 * (cfg.vol || 1), t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.42); });
};
shared.sound = (k) => { if (on()) sound(k); };

/* ---------- Where the sounds and the questions stand ---------- */
const flat = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const MAIN = /^(?:now, this part is important|in simple words|and here's the nice part)/i;                 // how the boxes with a main point begin
shared.mark = (items) => {
  if (!on()) return items;
  let k0 = 0, last = -99, secs = 0;
  items.forEach((it, k) => {
    const first = !items[k - 1] || items[k - 1].el !== it.el, kind = it.el.tagName === "H2" && first && !it.st ? "topic" : it.tone === "k" && it.force === 1 || MAIN.test(it.say) ? "key" : it.tone === "s" && it.force === 1 ? "care" : "";
    // A sound now and then keeps its meaning: main point and danger not more often than every 40 seconds
    if (kind && k && (kind === "topic" || secs - last > 40)) { it.snd = kind; it.wait = Math.max(it.wait || 0, 0.75); if (kind !== "topic") last = secs; }
    secs += shared.secs(it);
  });
  for (const c of texts.get(slug()) || []) {
    const head = c.before[0] === "#" && c.before.slice(1), want = !head && flat(c.before);
    const k = items.findIndex((it, j) => j > k0 && !it.ex && !it.kw && !it.st && (head ? it.el.id === head : flat(it.say).startsWith(want)));
    if (k < 0) continue; k0 = k; items[k].brk = true; items[k - 1].chk = c;
  }
  return items;
};
shared.due = (c) => on() && !busy && heard >= EVERY && Date.now() - (asked.get(c.q) || 0) > AGAIN;

/* ---------- The question ---------- */
const card = document.createElement("section"); card.className = "wake-card"; card.hidden = true; card.setAttribute("aria-label", "Keep me awake"); document.body.append(card);
const hide = () => { card.hidden = true; card.innerHTML = ""; };
let turn = 0; const one = (...l) => l[turn++ % l.length], esc = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
// Without the microphone: the question stands on a card, you say your answer for yourself or press a button. null: nobody can know if you answered
const alone = (c, el) => {
  const s = location.hash; let press = null; const never = () => new Promise(() => {}), gone = () => location.hash !== s || !busy;
  card.onclick = (e) => { const b = e.target.closest("[data-w]"); if (b && press) press(b.dataset.w); };
  return {
    say: (text, role, title) => new Promise((ok) => {
      if (gone()) return; card.hidden = false; card.innerHTML = `<b>${esc(title)}</b><p role="status">${esc(text)}</p>`;
      if (!aside(() => talk(el, text, { gap: 0.3, role }), false, (cut) => { if (cut === true) { busy = false; hide(); } else setTimeout(ok, 300); })) ok();
    }),
    hear: async (label, ms) => {
      if (gone()) return never();
      card.insertAdjacentHTML("beforeend", `<div>${c.kind === "yn" ? `<button type="button" data-w="yes">Yes</button><button type="button" data-w="no">No</button>` : `<button type="button" data-w="said">I said it</button>`}</div><i style="animation-duration:${ms}ms"></i>`);
      const got = await new Promise((ok) => { press = ok; const t = Date.now(), look = setInterval(() => { if (!press) return clearInterval(look); if (shared.playing()) { clearInterval(look); busy = false; hide(); } else if (Date.now() - t > ms) ok(null); }, 150); });
      press = null; return gone() ? never() : got;
    },
  };
};
const YES = /\b(?:yes|yeah|yep|yup|ya|haan?|true|right|correct|of course|sure|it (?:is|does|can|was)|they do)\b/i, NO = /\b(?:no|nope|nah|nahi|never|false|not|don't|doesn't|isn't|can't|won't|wrong)\b/i;
const REPEAT = /\b(?:repeat|say (?:it|that) again|pardon|what was the question|once more|come again)\b/i, ENOUGH = /^(?:please )?(?:stop asking.*|no (?:more )?questions?.*|stop (?:the )?questions?.*|stop)[.! ]*$/i;
const reply = (c, t) => {
  if (c.kind === "yn") { const no = NO.test(t), yes = !no && YES.test(t); return no || yes ? `${yes === c.yes ? one("Right.", "Yes, exactly.", "Correct.") : one("Not quite.", "Not this time.")} ${c.a}` : `The answer is ${c.yes ? "yes" : "no"}. ${c.a}`; }
  if (!c.ok || t === "said") return c.a;
  const low = ` ${flat(t)}`; return `${c.ok.some((w) => low.includes(" " + w)) ? one("Very good.", "Yes.", "Well said.") : "Compare it with mine."} ${c.a}`;
};
// go: { on: true } the lesson goes on afterwards; false: it stays and keeps the place
const run = (c, go) => async (io) => {
  const title = "Are you with me?"; sound("turn"); await wait(700);
  await io.say(`${one("Quick question.", "Now you.", "Your turn.", "Stay with me.")} ${c.q}`, "E", title);
  const ms = c.kind === "yn" ? 7000 : 10000; let t = await io.hear(c.kind === "yn" ? "Yes or no…" : "Say it aloud…", ms, c.kind === "yn" ? 800 : 1600);
  if (t && REPEAT.test(t)) { await io.say(c.q, "E", title); t = await io.hear("Your answer…", ms, 1600); }
  if (t === null) return void await io.say(c.kind === "yn" ? `The answer is ${c.yes ? "yes" : "no"}. ${c.a}` : c.a, "E", title);
  if (!t) { await io.say(`Hello? Are you still with me? ${c.q}`, "S", title); t = await io.hear("Your answer…", ms, 1600); }
  if (t && ENOUGH.test(t)) { go.off = true; return void await io.say("Okay, no more questions. Let's go on.", "E", title); }
  if (t) { missed = 0; return void await io.say(reply(c, t), "E", title); }
  if (++missed > 1) { missed = 0; go.on = false; return void await io.say("I think you need a rest now, and that's fine. I stop here and keep your place. Walk a little, drink some water, and come back later.", "K", "Time for a rest"); }
  sound("up"); await io.say("No answer, so let's wake up. Please stand up. Lift your arms, and take a deep breath.", "K", "Stand up");
  await wait(8000); await io.say(`Good. Here is the last part again, in short. ${c.short} Now let's go on.`, "K", "In short");
};
shared.ask = async (c, el) => {
  busy = true; heard = 0; asked.set(c.q, Date.now()); const go = { on: true }, ear = shared.ear && shared.ear.on() ? shared.ear : null;
  if (ear) { await ear.talk(run(c, go), () => go.on); busy = false; heard = 0; if (go.off) toggle(false); return; }
  await run(c, go)(alone(c, el)); hide(); busy = false; heard = 0; if (go.on) play();
};
window.LabAwake = { now: () => { heard = 1e4; }, state: () => ({ on: on(), heard, busy, missed, questions: (texts.get(slug()) || []).length }) };      // for checks from the console
load();
