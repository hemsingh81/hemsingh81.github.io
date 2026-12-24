/* Voice control: from the words that were heard to one thing to do. No page and no microphone here, so it can be tested alone:
   node learning/tools/check-commands.mjs */

// "Hey Hem": speech recognition also writes it as hey Ham, he Ham, hey him, hey Hum … ("he him" and "he hum" are normal English)
const HEM = "hem|ham|hum|hemm?|hems|him|hymn|hm+|hemp|ham's|hem's|aim|m|em|en|hen|ham?m|home|hemsingh";
const WAKE = new RegExp(`(?:^|[^a-z])(?:(?:hey|hay|hei|heya|ok|okay)[ ,.!-]+(?:${HEM})|(?:he|hi|hello)[ ,.!-]+(?:hem|ham|hemm|hems|hemp|hymn)|(?:heyhem|heyham|hayhem|mayhem))(?![a-z'])[ ,.!?-]*`, "gi");
// Where the words after the last "Hey Hem" start; -1: it wasn't said
export const wakeAt = (text) => { let at = -1; for (const m of text.matchAll(WAKE)) at = m.index + m[0].length; return at; };

// Weaker forms ("he have", "hey I'm", "he hemopen"): they count only when a real command follows
const WEAK = /(?:^|\s)(?:(?:hey|he|hay|hi|who)[ ,.!-]+(?:have|i'm|i am|am|hand|and|hey|then|him|hum|hen|end|en)[ ,.!-]+|(?:hey|he|hay|hi)[ ,.!-]+(?:hem|ham)(?=[a-z]{2,})|(?:jai|jay|jaya)[ -]*(?:hind|bheem|bhim|him|hem)[ ,.!-]+|(?:him|hem) (?:him|hem)[ ,.!-]+)/gi;
// While the lesson is quiet because somebody speaks, the start of "Hey Hem" may be lost ("hem skip this topic", "him slower")
const LOOSE = /(?:^|\s)(?:hem|ham|him|hum|hymn|hen|them|'em|em|am|have|hey|m)[ ,.!-]+/gi;
export const weakAt = (text, loose = false) => {
  for (const re of loose ? [WEAK, LOOSE] : [WEAK]) for (const m of text.matchAll(re)) { const at = m.index + m[0].length, rest = text.slice(at); if (!/^(?:read|done|said)\b/i.test(rest) && understand(rest)) return at; }
  // "Hey" and any one word in place of "Hem": "hey name where am I"
  const any = /(?:^|\s)(?:hey|hay|hi|hello|okay|ok)[ ,.!-]+[a-z']{1,8}[ ,.!-]+(?=\S)/i.exec(text), rest = any && text.slice(any.index + any[0].length);
  return any && plain(rest) ? any.index + any[0].length : -1;
};
// A whole command and nothing else, so it can also be meant without "Hey Hem": "where am I", "skip this topic"
export const plain = (text) => {
  const n = text.trim().split(/\s+/).length, c = n < 7 && understand(text);
  if (!c || /^(nothing|note|what|open|knew|sleepy)$/.test(c.do) || /^\W*(?:yes|yeah|no|ok|okay|enough|that's enough|find|look)\b/i.test(text) || /^\W*(?:\w+ )?minutes?\W*$/i.test(text)) return null;
  return c.do !== "search" || /^\W*search for /i.test(text) ? c : null;
};

const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6 };
const TO = { to: 2, too: 2, for: 4, fore: 4, won: 1, tree: 3, ate: 8, free: 3 };      // only right after "lesson"
const num = (w) => (w == null ? null : /^\d+$/.test(w) ? +w : NUM[w] || TO[w] || null);
const N = "(\\d+|" + Object.keys(NUM).join("|") + ")";
const nice = (s) => s.trim().replace(/^(?:the|a|an|about|word|words|term|topic|chapter|section|page|lesson) (?=\S)/, "").replace(/ (?:topic|chapter|section|page|lesson|please)$/, "").trim();
export const clean = (s) => ` ${s} `.toLowerCase().replace(/[“”"?!,;:]|\.(?=\s)/g, " ").replace(/['’]/g, "'").replace(/\s+/g, " ")
  // Words that are often heard wrongly
  .replace(/ (?:allison|alison|listen|lessen|leson|less than|a lesson) (?=(?:number )?(?:\d|one|two|to|too|three|tree|free|four|for|five|six|seven|eight|ate|nine|ten)\b)/, " lesson ").replace(/ as{1,2}(?= )/g, (x) => (x.length > 3 ? "s" : x)).replace(/^ (?:cause|paws|pose|boss|pos|pass|falls?|false|force) $/, " pause ")
  .replace(/^ (?:what's|what is|what|which) (?=the (?:film|movie|video) $)/, " watch ")
  .replace(/^ (?:who is|who's|quiz to|quick|whiz|which) me $/, " quiz me ")
  .replace(/^ (?:slow her|slova|slow a|slow up|slow our|so low|so|server) $/, " slower ").replace(/^ highlighte?rs? (?:this |that )?$/, " highlight this ")
  .replace(/^ (?:(?:please|okay|ok|now|and|so|well|um|uh|can you|could you|would you|will you|can we|let's|let us|i want to|i want you to|i'd like to|i would like to|just) )+/, " ").replace(/ (?:please|for me|right now|now|thanks|thank you)(?= $)/g, "").trim();

// The order matters: the first line that fits wins. Each gives what to do, and with what
const RULES = [
  [/^(?:never mind|nevermind|cancel|nothing|forget it|sorry)$/, () => ["nothing"]],
  [/^(?:what can i (?:say|do|ask)|help|help me|show (?:me )?(?:the |all )?commands|commands)$/, () => ["help"]],
  [/^(?:stop listening|(?:turn |switch )?(?:the )?(?:mic|microphone|mike) off|(?:turn|switch) off (?:the )?(?:mic|microphone|mike)|go to sleep|bye|goodbye|good night)$/, () => ["micoff"]],
  // Notes and marks
  [/^(?:take|make|write|add|save) (?:a |an |this )?note(?: that| about| to| of| saying)?(?: (.+))?$/, (m) => ["note", { text: m[1] || "" }]],
  [/^(?:highlight|mark|save|bookmark|remember) (?:this|that|it)(?: (?:sentence|line|part))?$/, () => ["mark"]],
  [/^(?:note(?: down)?|remember)(?: that)? (.+)$/, (m) => ["note", { text: m[1] }]],
  [/^(?:i(?:'m| am) (?:done|finished)|(?:mark|set) (?:this|it|the lesson|the chapter|this lesson|this chapter)(?: \w+)? (?:as )?(?:done|finished|complete|read)|finish(?: (?:this|the))?(?: lesson)?|done|lesson done)$/, () => ["finish"]],
  // Speed
  [/^(?:(?:play |read |speak |go |talk |make it |a |much |little |bit )*(?:slower|slow|slowly)(?: down)?(?: (?:a )?(?:little|bit|the speed))*|slow (?:it )?down.*|(?:this is |it's |that's |you(?:'re| are) )?(?:way )?too fast|decrease (?:the )?speed|reduce (?:the )?speed|speed down)$/, () => ["speed", { by: -0.15 }]],
  [/^(?:(?:play |read |speak |go |talk |make it |a |much |little |bit )*(?:faster|quicker|fast)(?: (?:a )?(?:little|bit))*|speed (?:it )?up.*|(?:this is |it's |that's |you(?:'re| are) )?(?:way )?too slow|increase (?:the )?speed)$/, () => ["speed", { by: 0.15 }]],
  [/^(?:play |read |speak |back |go |at |set |the |to |back to )*normal(?: speed)?$/, () => ["speed", { to: 1 }]],
  [/^(?:(?:set |change |put |make )?(?:the )?speed (?:to |at )?|(?:play |read )?at )?(\d(?:\.\d+)?|one|two|half|one and a half|one point \w+|1 1\/2)(?: ?x| times)?(?: speed)?$/, (m, t) => (/speed|x\b|times|^at /.test(t) ? ["speed", { to: /^\d/.test(m[1]) && !/ /.test(m[1]) ? +m[1] : m[1] === "half" ? 0.5 : /half|1\/2/.test(m[1]) ? 1.5 : /point/.test(m[1]) ? 1 + (NUM[m[1].split(" ").pop()] || 0) / 10 : NUM[m[1]] }] : null)],
  // Seconds and minutes
  [new RegExp(`^(?:go |skip |jump |move |rewind |take me )*(back(?:wards?)?|rewind|forwards?|ahead|skip)?(?: by)? ?${N} (second|minute)s?(?: (back(?:wards?)?|forwards?|ahead))?$`), (m, t) => ["skip", { by: num(m[2]) * (m[3] === "minute" ? 60 : 1) * (/back|rewind/.test(t) ? -1 : 1) }]],
  [/^(?:go |jump |skip |move )*(?:back|rewind|back) (?:a )?(?:little|bit|few seconds)(?: bit)?$|^rewind$|^(?:say (?:that|it) again|what did you say|pardon|come again|repeat|repeat (?:that|it)|once more|again|one more time)$/, () => ["skip", { by: -10, again: true }]],
  [/^(?:fast )?forward$|^(?:skip|go|jump) (?:ahead|forward)(?: a (?:little|bit))?$/, () => ["skip", { by: 10 }]],
  // Questions of the lesson
  [/^(?:show|tell|give|read|what is|what's)(?: me)?(?: the)? answer$/, () => ["answer"]],
  [/^(?:i (?:knew|know) (?:it|that|this)|got it|i got it|i was right|yes i knew it)$/, () => ["knew", { yes: true }]],
  [/^(?:not yet|i (?:didn't|did not|don't) know(?: (?:it|that|this))?|i was wrong)$/, () => ["knew", { yes: false }]],
  [/^(?:ask me|quiz me|test me|give me a question|question|ask me (?:a|the) question)$/, () => ["quiz"]],
  // Help with understanding
  [/^(?:give|tell|show)?(?: me)? ?(?:an?|one|another|one more|some)? ?(?:real |daily life |everyday |simple )*(?:life )?examples?$|^for example$/, () => ["example"]],
  [/^(?:explain|explain (?:this|that|it|again|more)(?: .*)?|tell me more|more details?|i (?:don't|do not|didn't|did not|can't) (?:understand|get|follow)(?: .*)?|i(?:'m| am) (?:lost|confused)|(?:in )?simpler(?: words)?|say (?:that|it|this) in simple(?:r)? words)$/, () => ["explain"]],
  [/^(?:recap|quick recap|(?:play|give me|read)(?: me)? (?:the |a )?(?:quick )?(?:recap|summary)|summari[sz]e(?: (?:this|it|the chapter))?|what did (?:we|i) learn)$/, () => ["recap"]],
  // Where am I, how long
  [/^(?:where am i|which (?:lesson|topic|chapter) is this|what(?:'s| is) this (?:lesson|topic|chapter)?|what are we (?:reading|learning))$/, () => ["where"]],
  [/^(?:how (?:much|long)(?: more)?(?: time)?(?: is| do we have| do i have| to go| until the end| will (?:it|this) take)*(?: left| remaining)?(?: .*)?|time left|how many (?:minutes|lessons)(?: are)?(?: left)?|what(?:'s| is) (?:the time left|my progress)|my progress)$/, () => ["left"]],
  // Lessons and chapters
  [new RegExp(`^(?:open|go to|start|play|show|read|take me to|jump to|move to|change to|i want)?(?: me)?(?: the)? ?(?:lesson|part)(?: number)? (\\d+|${Object.keys(NUM).concat(Object.keys(TO)).join("|")})$`), (m) => ["lesson", { k: num(m[1]) }]],
  [new RegExp(`^(?:open|go to|start|play|show)?(?: me)?(?: the)? ?${N}(?:st|nd|rd|th)? lesson$`), (m) => ["lesson", { k: num(m[1]) }]],
  [/^(?:go to |open |start |play |skip to |move to )?(?:the )?(next|previous|last) lesson$/, (m) => ["lesson", { by: m[1] === "next" ? 1 : -1 }]],
  [/^(?:go to |open |start |play |skip to |move to )?(?:the )?(next|previous|last) (?:chapter|page)$/, (m) => ["chapter", { by: m[1] === "next" ? 1 : -1 }]],
  [/^skip (?:this |the )?lesson$/, () => ["lesson", { by: 1 }]],
  [/^(?:repeat|restart|replay|start|read|play)(?: this| the)? lesson(?: again| over)?$|^(?:start (?:again|over|from the (?:beginning|start|top))|from the (?:beginning|start)|restart)$/, () => ["lesson", { by: 0 }]],
  [/^(?:skip|next)(?: (?:this|the|to the next|that|it|to next))?(?: (?:topic|part|section|one|heading))?$|^(?:go to |play |move to |jump to |skip to )?(?:the )?next(?: (?:topic|part|section|one))?$|^move on$|^change (?:the |this )?topic$/, () => ["part", { by: 1 }]],
  [/^(?:repeat|replay|restart|read|play)(?: this| the| that)? (?:topic|part|section)(?: again)?$|^(?:start|read) (?:this )?(?:topic|part|section) (?:again|over)$/, () => ["part", { by: 0 }]],
  [/^(?:rewind(?: this| the)? (?:topic|part|section))$/, () => ["part", { by: 0 }]],
  [/^(?:go to |play |move to )?(?:the )?(?:previous|last)(?: (?:topic|part|section|one))?$|^(?:go )?back (?:one|a) (?:topic|part|section)$/, () => ["part", { by: -1 }]],
  [/^(?:go )?back(?: to (?:the )?(?:results?|last page|previous page|lesson|story|where i was))?$|^go back$/, (m, t) => ["back", { page: / to /.test(t) }]],
  // Play
  [/^(?:pause|wait|hold on|one moment|(?:just )?a (?:moment|second|minute)|wait a (?:moment|second|minute)|be quiet|quiet|silence|shut up|stop (?:for )?a (?:moment|minute|second))$/, () => ["pause"]],
  [/^(?:stop|stop (?:it|reading|playing|the lesson|speaking|talking)|enough|that's enough)$/, () => ["stop"]],
  [/^(?:play|continue|resume|go on|carry on|keep going|start|start reading|read|read (?:it|this|to me|aloud)|play (?:it|the lesson|this)|listen|i(?:'m| am) back|yes)$/, () => ["play"]],
  // Who helps, voices, sound
  [/^(?:(?:turn|switch) (on|off) (?:the )?(student|keywords?|explanations?|explain(?:er)?)|(?:the )?(student|keywords?|explanations?|explain(?:er)?) (on|off)|(no|hide|mute|without|show|with) (?:the )?(student|keywords?|explanations?|explain(?:er)?))$/, (m) => { const who = m[2] || m[3] || m[6]; return ["who", { who: who[0] === "s" ? "talk" : who[0] === "k" ? "key" : "ex", on: m[1] ? m[1] === "on" : m[4] ? m[4] === "on" : /show|with$/.test(m[5]) }]; }],
  [/^(?:change|switch|another|a different|different|next|use another)(?: the| your)? voice$|^(?:use |play |read with )?(?:a |the )?(woman|women|female|man|men|male)(?:'s)?(?: voice)?$/, (m) => ["voice", { sort: !m[1] ? "" : /^(wom|fem)/.test(m[1]) ? "f" : "m" }]],
  [/^(?:show |open )?(?:me )?(?:the )?voices?(?: settings)?$/, () => ["voices"]],
  // The film and pictures
  [/^(?:watch|play|start|show|open)(?: me)?(?: the| a)? (?:film|movie|video)$/, () => ["film"]],
  [/^(?:close|exit|leave|stop)(?: the)? (?:film|movie|video|picture|diagram|image|window|menu|list|help|this|it)$|^close$|^exit$/, (m, t) => ["close", { menu: /menu/.test(t) }]],
  [/^(?:enlarge|zoom|open|show|make|expand)(?: me)?(?: the| this| that)? (?:picture|diagram|image|drawing|figure)(?: bigger| larger| full screen)?$|^(?:enlarge|full screen|show (?:me )?the picture)$/, () => ["picture"]],
  [/^(?:zoom in|bigger|make it bigger|larger)$/, () => ["zoom", { by: 1 }]], [/^(?:zoom out|smaller|make it smaller)$/, () => ["zoom", { by: -1 }]],
  [/^(?:explain|read|describe)(?: me)? (?:the |this )?(?:picture|diagram|image|drawing|figure)$/, () => ["explain", { fig: true }]],
  // The page
  [/^(?:scroll|move|page|go)(?: the page)? (down|up)(?: .*)?$/, (m) => ["scroll", { by: m[1] === "down" ? 1 : -1 }]],
  [/^(?:scroll |go |jump )?(?:back )?to (?:the )?(top|bottom|end)(?: of (?:the )?page)?$/, (m) => ["scroll", { to: m[1] === "top" ? 0 : 1 }]],
  [/^(?:(?:switch|change|turn on|go|use|set)(?: it| the)?(?: to)? )?(?:the )?(dark|light|night|day)(?: (?:mode|theme|colou?rs?))?(?: on)?$/, (m) => ["theme", { dark: /dark|night/.test(m[1]) }]],
  [/^(?:switch|change)(?: the)? (?:theme|colou?rs?)$/, () => ["theme"]],
  [/^(show|open|hide|close)(?: me)?(?: the)?(?: left)? (?:menu|lessons|list of lessons|all lessons|side ?bar)$|^(?:(menu))$/, (m) => ["menu", { on: !/hide|close/.test(m[1] || "") }]],
  [/^(?:focus(?: view| mode)?(?: on)?|full page)$/, () => ["focus", { on: true }]], [/^(?:focus(?: view| mode)? off|(?:leave|exit|close|stop)(?: the)? focus(?: view| mode)?)$/, () => ["focus", { on: false }]],
  // Breaks
  [/^(?:i(?:'m| am) (?:so |very |a bit |feeling )*(?:sleepy|tired|bored)|wake me up)$/, () => ["sleepy"]],
  [/^(?:(?:i need |take |start |have |time for )?a (?:short )?(?:break|walk)|break|break time)$/, () => ["rest"]],
  // Other pages
  [/^(?:go |open |take me |show )*(?:to )?(?:the )?(home|home page|start page|my learning|practi[sc]e(?: today)?|interviews?|mock interviews?|labs?)$/, (m) => ["page", { to: /home|start/.test(m[1]) ? "" : /my/.test(m[1]) ? "me" : /pract/.test(m[1]) ? "practise" : /inter/.test(m[1]) ? "mock" : "labs", name: m[1] }]],
  // Search, and its results
  [new RegExp(`^(?:open|show|go to|take|choose|play|read)(?: me)?(?: the)? (?:(?:result|number|one|link)(?: number)? )?${N}(?:st|nd|rd|th)?(?: (?:one|result|link|page))?$`), (m) => ["result", { k: num(m[1]) }]],
  [new RegExp(`^(?:the )?(first|second|third|fourth|fifth|sixth)(?: (?:one|result|link|page))?$`), (m) => ["result", { k: num(m[1]) }]],
  [/^(?:search|find|look|google)(?: (?:for|up|about|me|the|lab|some|new|topic|word))* (.+)$/, (m) => ["search", { q: nice(m[1]) }]],
  [/^(?:search|find)$/, () => ["search", { q: "" }]],
  [/^(?:what(?:'s| is| are| does)|who(?:'s| is| are)|define|meaning of|the meaning of|what do you mean by|explain|tell me (?:more )?about|teach me(?: about)?)(?: the meaning of| meant by)? (.+?)(?: mean| means| again)?$/, (m) => ["what", { q: nice(m[1]) }]],
  [/^(?:open|go to|go back to|jump to|skip to|move to|take me to|show(?: me)?|start|play|read|change(?: the)? topic to|change to|switch to|i want to (?:learn|read|hear)(?: about)?|learn(?: about)?)(?: the)? (.+)$/, (m) => ["open", { q: nice(m[1]) }]],
];
// The words, and other ways they may have been heard: the best guess first
export const understand = (...heard) => {
  for (const h of heard) {
    const t = clean(h); if (!t) continue;
    for (const [re, f] of RULES) { const m = t.match(re), r = m && f(m, t); if (r) return { do: r[0], ...(r[1] || {}), heard: t }; }
  }
  return null;
};

// Finds the name that fits best to what was said: names = [{ t: "The pattern map", … }]. Hidden differences ("bff", "b f f") don't count
const STOP = /^(?:the|a|an|of|and|to|in|on|for|is|how|with|about|chapter|lesson|topic)$/;
const flat = (s) => s.toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "");
const toks = (s) => s.toLowerCase().replace(/&/g, " and ").split(/[^a-z0-9]+/).filter((w) => w && !STOP.test(w)).map((w) => (w.length > 4 ? w.replace(/(?:ies|es|s)$/, "") : w));
// How many letters differ between two words
const far = (a, b) => { let row = [...Array(b.length + 1).keys()]; for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(n[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); row = n; } return row[b.length]; };
// The name that sounds nearest ("azure from tour": Azure Front Door), or null when nothing is near
export const nearest = (said, names) => { const f = flat(said); let best = null, top = 0.34; if (f.length > 5) names.forEach((n) => { const nf = flat(n.t), d = far(f, nf) / Math.max(f.length, nf.length); if (d < top) { top = d; best = n; } }); return best; };
export const bestOf = (said, names, least = 0.6) => {
  const f = flat(said), ws = toks(said); if (!f) return null;
  let best = null, top = 0;
  names.forEach((n) => {
    const nf = flat(n.t), nt = toks(n.t); if (!nt.length) return;
    let s = nf === f ? 2 : 0;
    if (!s && ws.length) { const hit = ws.filter((w) => nt.some((x) => x === w || (w.length > 4 && x.length > 4 && (x.startsWith(w) || w.startsWith(x))))).length; s = hit / ws.length * 0.8 + hit / nt.length * 0.4; if (f.length > 5 && nf.includes(f)) s = Math.max(s, 1); }
    if (!s && f.length > 3 && Math.abs(nf.length - f.length) < 3 && far(f, nf) <= (f.length > 7 ? 2 : 1)) s = 1;
    if (s > top + 1e-6) { top = s; best = n; }
  });
  return top >= least ? best : null;
};
