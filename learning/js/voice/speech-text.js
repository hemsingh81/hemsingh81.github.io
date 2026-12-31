/* Written text → what a person would say */
/* ---------- 1. Written text → what a person would say ---------- */
const SAY = [
  [/https?:\/\/\S+/g, "the link on screen"],
  [/\b(\d{4}-\d\d-\d\d)T(\d\d):(\d\d)(?::\d\d(?:\.\d+)?)?(?:(Z)|\+00:00)?(?![\d:])/g, (m, day, h, min) => `${day}, ${+h}:${min}${/(Z|\+00:00)$/.test(m) ? " UTC" : ""}`],
  [/\b(\d{4})-(\d\d)-(\d\d)\b/g, (m, y, mo, d) => (+mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31 ? `${+d} ${["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][mo - 1]} ${y}` : m)],
  // 07/03/2026 and 08-07-26: only the numbers, because nobody knows which one is the month
  [/\b(\d\d?)\/(\d\d?)\/(\d{4})\b/g, (m, a, b, y) => `${+a} slash ${+b} slash ${y}`], [/\b(\d\d)-(\d\d)-(\d\d)\b/g, (m, a, b, y) => `${+a}, ${+b}, ${+y}`],
  [/\be\.g\.,?/gi, "for example,"], [/\bi\.e\.,?/gi, "that is,"], [/\betc\./gi, "and so on."], [/\bvs\.?(?=\s)/gi, "versus"],
  [/\bCI\/CD\b/g, "C I C D"], [/\bTCP\/IP\b/g, "T C P I P"], [/\bI\/O\b/g, "I O"], [/\bRU\/s\b/g, "R U per second"], [/\b24\/7\b/g, "24 7"], [/\bpub\/sub\b/gi, "pub sub"], [/\bCh\.? (?=\d)/g, "Chapter "], [/\bpublish\/subscribe\b/gi, "publish subscribe"],
  [/₹\s?([\d,.]*\d)/g, "$1 rupees"], [/€\s?([\d,.]*\d)/g, "$1 euros"], [/\s*−\s*(?=\d)/g, " minus "], [/\s+–\s+/g, ", "],
  [/\bC#/g, "C sharp"], [/\bF#/g, "F sharp"], [/(^|[\s(])\.NET\b/g, "$1dot net"], [/\bASP\.NET\b/g, "A S P dot net"],
  [/\bK8s\b/gi, "Kubernetes"], [/\bkubectl\b/g, "kube control"], [/\bnginx\b/gi, "engine x"], [/\bIaC\b/g, "infrastructure as code"], [/\bPostgreSQL\b/g, "Postgres"], [/\bBYPASSRLS\b/g, "BYPASS RLS"],
  [/\bN-(\d)\b/g, "N minus $1"], [/\bp(50|90|95|99)(\.9+)?\b/gi, "P $1$2"],
  [/(\d)\s?×(?!\s*\d)/g, "$1 times"], [/\s*×\s*/g, " times "], [/\s*÷\s*/g, " divided by "], [/\s*→\s*/g, ", then "], [/\s*←\s*/g, " from "], [/\s*↔\s*/g, " and "],
  [/≈\s*|~(?=\d)/g, "about "], [/≥\s*/g, "at least "], [/≤\s*/g, "at most "], [/±\s*/g, "plus or minus "], [/\s*≠\s*/g, " is not "], [/∞/g, "infinity"], [/²/g, " squared"], [/³/g, " cubed"],
  [/(\d)\s*[–-]\s*(?=\d)/g, "$1 to "], [/\s*[·•]\s*/g, ", "], [/[✅✓✔]/g, "yes"], [/[❌✗✘]/g, "no"],
  [/(\d)\s?[µμ]s\b/g, "$1 microseconds"], [/(\d)\s?ms\b/g, "$1 milliseconds"], [/\b1 (millisecond|microsecond)s\b/g, "1 $1"],
  [/(\d)\s?([KMGTP])i?B\b/g, (m, n, u) => `${n} ${{ K: "kilobytes", M: "megabytes", G: "gigabytes", T: "terabytes", P: "petabytes" }[u]}`],
  [/\/(s|sec)\b/g, " per second"], [/(\d)%/g, "$1 percent"], [/\s*&\s*/g, " and "],
  [/([a-z])\/(?=[a-z])/gi, "$1 or "], [/([a-z])([A-Z][a-z])/g, "$1 $2"], [/_+/g, " "], [/[`*{}[\]|<>\\]/g, " "],
  [/[\p{Extended_Pictographic}\u{FE0F}\u{20E3}\u{200D}]/gu, " "], [/\s*—\s*/g, ", "], [/\s+/g, " "], [/\s+([,.;:!?])/g, "$1"], [/,\s*,/g, ","],
];
// People don't read brackets out; they say them as an aside. "CQRS (Command Query ...)" → "CQRS, which stands for ..."
const aside = (m, word, inside) => {
  const initials = (inside.match(/\b\p{L}/gu) || []).join("").toUpperCase();
  const w = word.replace(/[^A-Za-z]/g, "").toUpperCase();
  if (/^[A-Z][A-Za-z]*[A-Z]s?$/.test(word) && w.length > 1 && initials.startsWith(w[0]) && w.replace(/S$/, "").split("").every((c) => initials.includes(c))) return `${word}, which ${/[A-Z]s$/.test(word) ? "stand" : "stands"} for ${inside},`;
  if (/^[A-Z]{2,6}s?$/.test(inside)) return `${word}, or ${inside} for short,`;
  if (/^(an?|the) /.test(inside)) return `${word}, that's ${inside},`;
  if (/^[a-z][a-z -]*$/.test(inside) && inside.split(" ").length <= 4 && !/^(and|or|but|for|see|with|in|on|to|from|not|one|about|at|by|if|as|like|also|only|per|then|plus|both|no|yes|optional|illustrative|example|called|known)\b/.test(inside)) return `${word}, or ${inside},`;
  return `${word}, ${inside},`;
};
// Joining a sentence to a few words said before it: "First, " + "The queue" → "First, the queue"
export const tidy = (t) => t.replace(/,\s*(?=[.,;:!?])/g, "").replace(/([.!?])["”']?\.$/, "$&").replace(/([.!?]["”'])\.$/, "$1");
export const join = (a, b) => a + (a && /^(\p{Lu}\p{Ll}+|A)\s(?!\p{Lu})/u.test(b) ? b[0].toLowerCase() + b.slice(1) : b);
const NOT = { "can not": "can't", cannot: "can't", "will not": "won't" };
const CHAT = [
  [/([^\s(]+)\s\(([^()]{2,90})\)/g, aside],
  [/\b(cannot|(?:do|does|did|is|are|was|were|has|have|had|would|should|could|will|can) not)\b(?=\s[a-z])/g, (m) => NOT[m] || m.replace(" not", "n't")],
  [/\b(you|we|they|it) will(?=\s[a-z])/gi, "$1'll"], [/(^|[.,;:!?]\s)(it|that|there) is(?=\s[a-z])/gi, "$1$2's"], [/(^|[.,;:!?]\s)(you|we|they) are(?=\s[a-z])/gi, "$1$2're"],
  [/,\s*([.,;:!?])/g, "$1"], [/;$/, "."],
];
export const run = (list, t) => list.reduce((s, [a, b]) => s.replace(a, b), t);
export const speak = (t) => run(CHAT, run(SAY, t.replace(/\(([^()]{2,90})\)/g, (m) => m))).trim().replace(/^[,;:.]\s*/, "");

/* What a teacher says around the text. Lists of phrases are used in turn, so it doesn't repeat itself. */
const turn = (list) => { let k = 0; return () => list[k++ % list.length]; };
export const teacher = () => ({
  code: turn(["I've put the code on the screen. Take a quick look, and then we'll go on.", "Here's how that looks in code. Have a look for a moment.", "Now look at the code on your screen. Don't worry about every line, just get the idea.", "There's some code here. Pause me if you want to read it slowly."]),
  picture: turn(["Have a look at the picture on the screen. Follow the arrows with your eyes.", "Here's a diagram of what I just said. Take a moment with it.", "Look at the diagram now. It shows how the parts connect.", "This is easier to see in a picture, so have a look at the screen."]),
  table: turn(["Let me walk you through this table.", "There's a table here. Let's go through it together.", "Let's look at the table, one row at a time."]),
  answer: turn(["What do you think? Take a moment. Okay, here's the answer.", "Think about it before I tell you. Right, let's check.", "Have a guess first. Okay, here's what I would say.", "Pause me if you need more time. Now, the answer."]),
  about: turn(["Now, let's talk about", "Next, let's look at", "Okay, let's move on to", "Now I want to show you"]),
  next: turn(["Okay, next.", "Now, the next point.", "Let's keep going.", "Alright."]),
  explain: turn(["Okay, let me explain that with an example.", "Let me put that in my own words.", "Let's stop here for a moment, and I'll explain.", "So, what does that really mean? Let me show you.", "Let me make that easier with an example."]),
  on: turn(["Okay, let's go on.", "", "Right, let's carry on.", "", "Okay, back to it.", ""]),
  goal: turn(["You'll be able to", "You'll know how to", "You'll also be able to"]),
});
const HEADS = [
  [/^learning objectives$/i, "First, let me tell you what you'll learn today."], [/^in short$/i, "Let me give you the short version first."],
  [/^words you need$/i, "Before we go on, here are some words you'll hear a lot."], [/^key takeaways$/i, "Okay, let's go over the main points one more time."],
  [/^check yourself$/i, "Now it's your turn. Let's see how much you remember."], [/^common mistakes$/i, "Now let's talk about the mistakes people often make."], [/^summary$/i, "So, let's sum up what we've learned."], [/^check your (understanding|knowledge)$/i, "Now it's your turn. Let's see how much you remember."],
  [/^interview corner$/i, "Now, let's see how this comes up in an interview."], [/^(production )?war stories$/i, "Now let me tell you some stories about things going wrong."],
  [/^(next steps|where to go next|what next\??)$/i, "So, where do you go from here?"], [/^mini-challenges$/i, "I have some small challenges for you."],
  [/^rapid-fire round$/i, "Let's do some quick questions. Try to answer before I do."], [/^the crisis$/i, "Let me tell you how the trouble started."],
  [/^under the hood$/i, "Now, let's look inside and see how it really works."], [/(^| )in plain english$/i, "Let me explain it in simple words."],
];
export const LABELS = [
  [/^(production )?war story:\s*/i, "Let me tell you a story. "], [/^interview tip:\s*/i, "Here's a tip for your interview. "], [/^watch out[!:.]\s*/i, "Be careful here. "],
  [/^mini-challenge:\s*/i, "Here's a small challenge for you. "], [/^rule of thumb:\s*/i, "Here's a simple rule to remember. "], [/^key idea:\s*/i, "The main idea is this. "],
  [/^in plain english:\s*/i, "In simple words, "], [/^deep dive:\s*/i, "If you want to go deeper: "], [/^quick answer:\s*/i, "The quick answer is this. "], [/^scenario[.:]\s*/i, "Picture this. "],
  [/^the idea[.:]\s*/i, "Here's the idea. "], [/^try this yourself:\s*/i, "Here's something you can try yourself. "], [/^aha!\s*/i, "And here's the nice part. "],
  [/^note\.?$/i, "One small note here."], [/^tip\.?$/i, "Here's a tip."], [/^important\.?$/i, "Now, this part is important."], [/^(caution|warning)\.?$/i, "Be careful with this one."],
  [/^after reading this page, you'll be able to:$/i, "By the end of this chapter, you can do all of these things."],
];
const DOING = /^(choose|build|use|pick|write|add|make|test|start|avoid|check|keep|design|set|turn|send|run|measure|put|create|deploy|read|know|find|fix|stop|don't|do|say|ask|show|let|give|name|plan|move|split|trust|never|always)\b/i;
export const heading = (t, big, T) => {
  const x = t.replace(/[.:,]+$/, ""), words = x.split(" ").length;
  const known = HEADS.find(([re]) => re.test(x));
  if (known) return known[1];
  // Headings that follow a template in many chapters: "Event sourcing: The Simple Concept"
  const part = x.match(/^(.+): (the simple concept|how it works.*|the microsoft.*stack|real-world use case|trade-offs.*)$/i);
  if (part) return ({ t: `What is ${part[1]}, in simple words?`, h: `So how does ${part[1]} work? Let's follow it step by step.`, m: `Which Azure services do we use for ${part[1]}?`, r: `Let's see a real example of ${part[1]}.`, o: `So what's good about ${part[1]}, and what's not so good?` })[/^trade/i.test(part[2]) ? "o" : /^the m/i.test(part[2]) ? "m" : part[2][0].toLowerCase()];
  if (/^Q\d+/.test(x)) return x.replace(/^Q(\d+)[.:]?\s*/, "Question $1. ");
  if (/^\d+\.\s/.test(x)) return "Number " + x;
  if (/\?$/.test(x)) return big ? join("So, ", x) : x;
  if (/^(how|why|what|when|where)\b/i.test(x)) return join("Let's see ", x);
  if (!big) return x;
  return words <= 8 && !DOING.test(x) && (/^(the|a|an|two|three|four|five|\w+ing)\b/i.test(x) || words <= 4) ? join(T.about() + " ", x) : `${T.next()} ${x}`;
};
