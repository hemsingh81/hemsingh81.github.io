/* Small conversations with the learner: teach me, ask me, an interview, and what you asked last time.
   io (listen.js): say(text, role, title) speaks and waits until it is spoken; hear(label, ms, quiet) gives back what you said, "" for silence.
   The questions and the main points of a right answer are written ahead (explain/ask/quiz/<chapter>.json). ask.js checks which points you said.
   It never says "wrong": it only knows which points it heard */
import { check, answerTo, remember, known, quizOf, nameOf } from "lab/ask";

const STOP = /^(?:(?:please |ok(?:ay)? |no )?(?:stop|enough|exit|quit|end|finish|cancel|leave)(?: (?:it|this|here|now|the (?:quiz|interview|questions?)))*|that's (?:all|enough)|no more(?: questions?)?|(?:go )?(?:back|continue)(?: (?:to|with))?(?: the lesson)?)[.! ]*$/i;
const SKIP = /^(?:skip(?: (?:it|this|this one|this question))?|next(?: (?:one|question))?|pass|(?:sorry )?i (?:don't|do not) (?:know|remember)(?: (?:it|this|that|the answer))?|no idea|not sure|leave it|(?:tell|show|give)(?: me)?(?: the)? answer|what(?:'s| is)(?: the)? answer|i forgot(?: it)?)[.! ]*$/i;
const REPEAT = /\b(?:repeat|say (?:it|that) again|pardon|what was the question|once more|come again)\b/i, HINT = /^(?:(?:give me |can i have )?(?:a )?(?:hint|clue)|help(?: me)?)\b/i;
const NO = /\b(?:no|nope|nahi|not|don't|didn't|can't|confus\w*|unclear|again|simpler|hard|difficult|later)\b/i, YES = /\b(?:yes|yeah|yep|ya|haan?|sure|ok(?:ay)?|clear|got it|understood|understand|of course|please|right|fine|go ahead|go on|next|ready|one more|another)\b/i;
const QUESTION = /^(?:what|why|who|when|where|which|how|is|are|does|do|did|can)\b/i;
let turn = 0; const one = (...l) => l[turn++ % l.length];
const cap = (s) => s[0].toUpperCase() + s.slice(1), low = (s) => s.split(/(?<=[.!?])\s+/).map((x) => x.trim()).join(" ");
const listing = (l) => l.map((p) => cap(p.p) + ".").join(" ");

// One question. Gives { got, n } or "stop"
const askOne = async (io, item, { interview = false } = {}) => {
  const title = interview ? "Interview" : "Your turn"; let said = "", tries = 0;
  await io.say(item.q, "S", title);
  for (;;) {
    const t = await io.hear("Your answer…", interview ? 20000 : 15000, interview ? 3200 : 2600);
    if (STOP.test(t)) return "stop";
    if (REPEAT.test(t) && t.split(" ").length < 8) { await io.say(item.q, "S", title); continue; }
    if ((!t || HINT.test(t)) && tries++ < 1) { await io.say(`${t ? "" : "Take your time. "}${item.hint || "Say it in your own words. One sentence is enough."}`, "E", "A little help"); continue; }
    said = SKIP.test(t) ? "" : t; break;
  }
  const hits = said ? await check(item, said) : item.points.map(() => false), got = item.points.filter((p, k) => hits[k]), miss = item.points.filter((p, k) => !hits[k]), n = item.points.length;
  remember(item.topic, got.length === n ? 1 : got.length ? 0 : -1);
  const full = `${one("A full answer is this.", "You could say it like this.", "Here is a good answer.")} ${low(item.full)}`;
  if (!said) await io.say(`No problem. ${full}`, "E", "The answer");
  else if (!miss.length) await io.say(`${one("Very good.", "Yes, well said.", "Exactly.")} I think you said ${n === 2 ? "both main points" : "all the main points"}. Compare it with mine. ${low(item.full)}`, "E", `${n} of ${n} points`);
  else if (got.length) await io.say(`${one("Good, a part of it is there.", "That's a good start.")} I didn't hear this. ${listing(miss)}${interview ? " " + full : ""}`, "E", `${got.length} of ${n} points`);
  else await io.say(`I didn't hear the main points yet. ${full}`, "E", `0 of ${n} points`);
  return { got: got.length, n };
};

// "Teach me about saga": explain, ask if it is clear, simpler words and an example when it isn't, then you say it yourself
export const teach = (e) => async (io) => {
  const title = cap(nameOf(e)), parts = [["s", "Then in simpler words."], ["eg", "Here is an example."], ["more", "One more thing helps."]].filter(([k]) => e[k]); remember(nameOf(e), null, e.slug);
  await io.say(e.a, "E", title);
  for (let more = 0; more < 4; more++) {
    await io.say(more ? one("Is it clear now?", "Is that better?") : "Is that clear?", "E", title); const t = await io.hear("Yes, no, or ask me", 9000, 900);
    if (STOP.test(t)) return;
    if (QUESTION.test(t) && t.split(" ").length > 2) { const a = await answerTo(t); await io.say(a || "I don't find that in the Learning Lab.", "E", title); continue; }
    if (!t || !NO.test(t)) break;
    const p = parts.shift(); if (!p) { await io.say("Then let it rest. Read this part once more later, it often gets clear the second time.", "E", title); return; }
    await io.say(`${p[1]} ${e[p[0]]}`, "E", title);
  }
  const item = quizOf(nameOf(e)); if (!item) return void await io.say(`Good. ${e.eg ? "Remember it like this. " + e.eg : "That was all."}`, "E", title);
  await io.say("Good. Now you.", "E", title); const r = await askOne(io, item);
  if (r !== "stop") await io.say("Now let's go on.", "E", title);
};

// "Ask me": one question after the other, as long as you like
export const quiz = (items) => async (io) => {
  let got = 0, n = 0;
  for (const [k, item] of items.entries()) {
    const r = await askOne(io, item); if (r === "stop") break; got += r.got; n += r.n;
    if (k === items.length - 1) break;
    await io.say(one("One more?", "Another question?"), "E", "Your turn"); const t = await io.hear("Yes or no", 7000, 700); if (!t || STOP.test(t) || NO.test(t) && !YES.test(t)) break;
  }
  await io.say(n > 3 ? `You said ${got} of ${n} main points. Speaking is the best way to remember. Let's go on.` : "Okay, let's go on.", "E", "Well done");
};

export const interview = (items) => async (io) => {
  await io.say(`Let's do a short interview, with ${["no", "one", "two", "three", "four", "five", "six"][items.length] || items.length} questions. Answer in a few sentences and take your time. Say stop when you want to end.`, "S", "Interview");
  const all = [];
  for (const [k, item] of items.entries()) {
    await io.say(k ? k === items.length - 1 ? "The last question." : "Next question." : "First question.", "S", `Question ${k + 1} of ${items.length}`);
    const r = await askOne(io, item, { interview: true }); if (r === "stop") break; all.push({ ...r, item });
  }
  if (!all.length) return void await io.say("Okay, another time.", "S", "Interview");
  const got = all.reduce((a, x) => a + x.got, 0), n = all.reduce((a, x) => a + x.n, 0), weak = all.filter((x) => x.got < x.n).sort((a, b) => a.got / a.n - b.got / b.n)[0];
  await io.say(`That was the interview. I heard ${got} of ${n} main points. ${weak ? `Practise this one again. ${weak.item.q}` : "You had all of them. Very good."}`, "S", `${got} of ${n} points`);
};

// The first time on another day: what you asked last time
export const review = (item, asked) => async (io) => {
  if (!asked) { await io.say(`Welcome back. ${known(item.topic) ? `Last time we talked about ${known(item.topic)}` : "Last time you asked me something about this chapter"}. Shall I ask you about it?`, "E", "Do you remember?"); const t = await io.hear("Yes or no", 7000, 700); if (!t || STOP.test(t) || NO.test(t) || !YES.test(t)) return void await io.say("Okay, let's go on.", "E", "Do you remember?"); }
  const r = await askOne(io, item); if (r !== "stop") await io.say("Now let's go on.", "E", "Do you remember?");
};
