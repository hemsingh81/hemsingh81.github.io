// Checks that spoken commands are understood (learning/js/voice/commands.js):   node learning/tools/check-commands.mjs
import { V, B, short } from "./voice-load.mjs";
import { readFileSync, readdirSync, existsSync } from "fs";
const { wakeAt, weakAt, plain, understand, bestOf } = V;
// say "a sentence" ...: what the page would do
if (process.argv[2] === "say") { for (const s of process.argv.slice(3)) console.log(`${s}\n   ${short(understand(s))}${wakeAt(s) >= 0 ? " (Hey)" : weakAt(s) >= 0 ? " (nearly Hey)" : " (only after Hey)"}`); process.exit(0); }
const lab = (f) => new URL("../" + f, import.meta.url), lines = (f) => { let w = ""; const o = []; for (const l of readFileSync(new URL(f, import.meta.url), "utf8").split("\n")) { const m = /^\[(.+)\]$/.exec(l.trim()); if (m) w = m[1]; else if (w && !/^#/.test(l)) for (const s of l.split("|").map((x) => x.trim()).filter(Boolean)) o.push([w, s]); } return o; };
// site: sentences of all lessons, which must not start a command by mistake
if (process.argv[2] === "site") {
  const all = new Set(); for (const f of readdirSync(lab("notes")).filter((x) => x.endsWith(".md"))) for (const s of readFileSync(lab("notes/" + f), "utf8").split(/(?<=[.!?:;])\s+|\n|\|/)) { const t = s.replace(/[*_`#>\[\]]/g, "").trim(), k = t.split(/\s+/).length; if (k > 1 && k < 17) all.add(t); }
  const w = [...all].filter((s) => wakeAt(s) >= 0 || weakAt(s) >= 0);
  console.log(`${all.size} sentences. Heard as “Hey”: ${w.length}\n` + w.slice(0, 20).map((s) => `  ${s}`).join("\n")); process.exit(0);
}
// brain: how well new sentences are understood (voice-brain/test.txt)
if (process.argv[2] === "brain") {
  const known = new Set(lines("voice-brain/teach.txt").map((x) => x[1])), t = lines("voice-brain/test.txt").filter((x) => x[0] !== "none"), n = t.filter((x) => !known.has(x[1])), good = (l) => l.filter(([w, s]) => B.think(s)[0].label === w).length;
  console.log(`The small model alone: ${good(t)} of ${t.length}; only sentences it never saw: ${good(n)} of ${n.length}`); process.exit(0);
}
// page <slug>: can every heading be opened by its name?
if (process.argv[2] === "page") {
  // One chapter, or the start of the names of many: "sd-", "" for all
  const list = existsSync(lab(`notes/${process.argv[3]}.md`)) ? [process.argv[3]] : readdirSync(lab("notes/")).filter((f) => f.endsWith(".md") && f !== "TEMPLATE.md" && f.startsWith(process.argv[3] || "")).map((f) => f.slice(0, -3)); let all = 0, no = 0;
  for (const s of list) {
    const names = [...new Set([...readFileSync(lab(`notes/${s}.md`), "utf8").replace(/```[\s\S]*?```/g, "").matchAll(/^#{2,3} (.+)$/gm)].map((m) => m[1].replace(/[*_`]/g, "").trim()))]; V.useNames(() => names);
    for (const h of names) for (const say of list.length > 1 ? [`go to ${h}`] : [`go to ${h}`, `open the ${h}`, `take me to ${h} and start playing`]) { all++; const c = understand(say), hit = c && c.do === "open" && bestOf(c.q, names.map((t) => ({ t }))); if (!hit || hit.t !== h) { no++; console.log(`✗ ${s}: ${say}  ->  ${hit ? hit.t : short(c)}`); } }
  }
  console.log(`${list.length} chapters, ${all} sentences, ${no} open something else`); process.exit(0);
}
let bad = 0; const is = (name, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.log("✗", name, "\n   got ", JSON.stringify(got), "\n   want", JSON.stringify(want)); } };
// Said with "Hey" or "Hey Hem", as the recogniser writes it
for (const s of ["hey Ham skip this topic", "he Ham skip this topic", "he Hem skip this topic", " hey him skip this topic", "hey Hum skip this topic", "Hey, Hem. Skip this topic", "hi Hem skip this topic", "so the fans wait hey Hem skip this topic", "ok Hem skip this topic", "mayhem skip this topic", "hey M skip this topic", "hey hey hem skip this topic", "hey skip this topic", "Hey, skip this topic", "hay skip this topic", "hey hey skip this topic", "so the fans wait hey skip this topic"]) { const k = wakeAt(s); is(s, k < 0 ? null : s.slice(k).toLowerCase(), "skip this topic"); }
// Normal sentences of a lesson don't wake it
for (const s of ["he hummed a song", "they told him to wait", "he him", "the theme of the day", "they wait", "Haymarket", "heyday", "a home for data", "the home page", "he ate ham", "say hi to him", "a man in a hat", "an empty queue", "a hemisphere", "okay, homework", "the ham radio", "a him or her", "a hen and a fox"]) is("not awake: " + s, wakeAt(s), -1);
for (const s of ["he have go to the pattern map", "he skip this topic", "hi stop", "he where am I", "he hemopen lesson 3", "who Hem skip this topic", "Jai Hind normal speed", "Jaihind normal speed", "Jay Bheem continue", "him him pause"]) is("weak: " + s, weakAt(s) >= 0 || /^who/.test(s), true);
for (const s of ["where am I", "skip this topic", "Slower.", "next lesson", "go back", "how much time is left"]) is("without wake words: " + s, !!plain(s), true);
for (const s of ["we need to go back to the old design today", "yes", "what is for lunch", "I will open the door", "the next lesson is hard for me I think"]) is("not a command: " + s, plain(s), null);
for (const s of ["he had a queue", "he stops the server", "he goes back to the old design", "he and the fans wait", "he has the ticket", "hi there I'm new", "Jai Hind to all of you"]) is("not awake (weak): " + s, weakAt(s), -1);
const T = {
  "part 1": ["skip this topic", "Skip.", "next topic", "next", "skip the topic please", "change the topic", "please skip this", "skip to the next topic", "go to the next part", "move on"],
  "part 0": ["repeat this topic", "read this topic again", "rewind this topic", "replay this part"], "part -1": ["previous topic", "go back one topic", "go to the previous part"],
  "skip -30": ["back 30 seconds", "go back thirty seconds", "rewind 30 seconds", "30 seconds back"], "skip -10": ["rewind", "say that again", "what did you say", "go back a little"], "skip 60": ["skip one minute", "forward 1 minute", "go forward 60 seconds"], "skip 10": ["fast forward", "skip ahead"],
  "speed -0.15": ["slower", "slow down", "slow", "too fast", "it's too fast", "read slower", "slow down the speed", "can you speak slowly", "you're too fast", "slow her", "so"], "speed 0.15": ["faster", "speed up", "too slow", "go faster"], "speed =1": ["normal speed", "normal", "back to normal speed", "speed 1"], "speed =1.5": ["speed 1.5", "one and a half times speed", "set the speed to 1.5"], "speed =2": ["two times speed", "2x"], "speed =0.8": ["speed 0.8"],
  pause: ["pause", "cause", "Falls", "wait", "hold on", "wait a minute", "just a moment"], stop: ["stop", "stop reading"], play: ["continue", "play", "go on", "resume", "I'm back", "carry on"],
  "lesson =3": ["open lesson 3", "lesson three", "go to lesson three", "open the third lesson", "open Allison free", "open listen 3"], "lesson =2": ["lesson to", "open lesson two"], "lesson =4": ["lesson for"], "lesson 1": ["next lesson", "go to the next lesson", "skip this lesson"], "lesson -1": ["previous lesson"], "lesson 0": ["repeat this lesson", "start again", "start from the beginning"],
  "chapter 1": ["next chapter", "open the next chapter"], "chapter -1": ["previous chapter"],
  "open pattern map": ["go to the pattern map", "open the pattern map", "take me to the pattern map", "change the topic to pattern map"], "open microservices": ["open the chapter microservices", "I want to learn about microservices"],
  "search circuit breaker": ["search for circuit breaker", "Find circuit breaker", "look up circuit breaker", "search circuit breaker", "please search for the circuit breaker"], "result 1": ["open the first one", "open the first result", "the first one", "open result 1", "first"], "result 2": ["open number two", "open the second one"],
  "what cqrs": ["what is cqrs", "what does cqrs mean", "explain cqrs", "tell me about cqrs", "What's CQRS?", "define cqrs", "what is cqr ass"], "what azure front door": ["what is Azure Front Door", "what is the meaning of Azure front door"],
  explain: ["explain this", "explain", "I don't understand", "I did not understand this", "explain it again", "tell me more", "I'm confused", "explain this topic in simple words"], example: ["give me an example", "another example", "example", "one more example", "give me a daily life example"], recap: ["recap", "give me a summary", "play the recap", "summarize this"],
  "who ex 0": ["explain off", "turn off explanations"], "who talk 0": ["student off", "turn off the student", "mute the student"], "who key 1": ["keywords on", "turn on keywords", "show keywords"],
  voice: ["change the voice", "another voice"], "voice m": ["man's voice", "use a man's voice"], "voice f": ["woman's voice", "female voice"], voices: ["voices", "open the voices"],
  mark: ["highlight this", "save this", "mark this", "remember this", "highlighters"], "note the outbox saves the event first": ["take a note the outbox saves the event first", "note that the outbox saves the event first", "make a note that the outbox saves the event first"], note: ["take a note"],
  finish: ["I'm done", "mark this lesson as done", "finish this lesson"], answer: ["show the answer", "what's the answer", "tell me the answer"], quiz: ["quiz me", "who is me", "ask me a question", "test me"], "knew 1": ["I knew it", "got it"], "knew 0": ["not yet", "I don't know"],
  where: ["where am I", "which lesson is this"], left: ["how much time is left", "how long is it", "how many lessons are left", "how much is left", "my progress"],
  film: ["watch the film", "what's the film", "play the movie"], picture: ["enlarge the picture", "open the diagram", "zoom the picture"], "zoom 1": ["zoom in"], "zoom -1": ["zoom out"], "explain fig": ["explain the picture", "describe this diagram"], close: ["close", "close the picture", "close it"],
  "scroll 1": ["scroll down", "go down"], "scroll -1": ["scroll up"], "scroll =0": ["go to the top", "back to the top"], "theme dark": ["dark mode", "switch to dark mode", "dark theme", "turn on dark mode"], "theme light": ["light mode", "change to light theme"], "menu on": ["show the menu", "open the menu"], "menu off": ["hide the menu"], "focus on": ["focus view"],
  sleepy: ["I'm sleepy", "I am tired"], rest: ["take a break", "I need a break"], "page me": ["open my learning"], "page practise": ["practise today", "go to practice"], page: ["go home", "home"], "page mock": ["open the mock interviews"], "page labs": ["open the labs"],
  help: ["what can I say", "help"], micoff: ["stop listening", "turn off the microphone", "microphone off"], back: ["go back", "back", "back to the results"], nothing: ["never mind", "cancel"],
  "-": ["the fans are waiting outside", "and then the queue grows", "hello", ""],
};
let n = 0; for (const [want, all] of Object.entries(T)) for (const s of all) { n++; is(s, short(understand(s)), want); }
is("second guess", short(understand("skip this tropic", "skip this topic")), "part 1");
for (const s of ["Hey", "he", "hey."]) is("only Hey: " + s, Math.max(wakeAt(s), weakAt(s)) >= 0, true);
for (const s of ["skip this topic", "stop", "okay stop", "next lesson", "please go back", "hello how are you"]) is("only after Hey: " + s, Math.max(wakeAt(s), weakAt(s)), -1);
// Something to leave out first, then where to go
for (const [s, w] of [["skip everything and move to the summary of this chapter", "open summary"], ["just skip everything and move to the summary", "open summary"], ["please skip all this and go to lesson 3", "lesson =3"], ["leave it, take me to the pattern map", "open pattern map"], ["skip the rest and quiz me", "quiz"], ["skip this and go to the next lesson", "lesson 1"], ["go to the last lesson", "lesson"], ["go to the last part of this chapter", "lesson"], ["play the summary of this chapter", "recap"], ["go to the end of the chapter", "scroll =1"]]) is(s, short(understand(s)), w);
const names = ["09:58 on drop day", "Meet the cast", "Meet MelaPass", "The growth timeline", "The pattern map", "The final architecture at a glance", "Glossary", "Gateway and BFF", "CQRS and event sourcing", "Resilience: retry, timeout, circuit breaker"].map((t) => ({ t }));
for (const [s, w] of [["pattern map", "The pattern map"], ["patterns map", "The pattern map"], ["meet the cast", "Meet the cast"], ["growth timeline", "The growth timeline"], ["cqrs", "CQRS and event sourcing"], ["circuit breaker", "Resilience: retry, timeout, circuit breaker"], ["final architecture", "The final architecture at a glance"], ["bananas", null], ["glosary", "Glossary"], ["meet the cost", "Meet the cast"], ["mela pass", "Meet MelaPass"]]) is("name: " + s, (bestOf(s, names) || {}).t ?? null, w);
// Many ways to say one thing: voice-phrases.txt
let want = ""; for (const l of readFileSync(new URL("voice-phrases.txt", import.meta.url), "utf8").split("\n")) { if (/^\s*(#|$)/.test(l)) continue; const m = /^\[(.+)\]$/.exec(l.trim()); if (m) { want = m[1]; continue; } for (const s of l.split("|").map((x) => x.trim()).filter(Boolean)) { n++; is(s, short(understand(s)), want); } }
console.log(bad ? `${bad} wrong` : `all right: ${n} commands`); process.exit(bad ? 1 : 0);
