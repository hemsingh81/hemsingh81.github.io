/* Voice control: from the words that were heard to one thing to do. No page and no microphone here, so it can be tested alone:
   node learning/tools/check-commands.mjs */

import { NUM, num as said, meaning } from "lab/meaning";
import { think, command } from "lab/brain";

// "Hey" wakes it. "Hey Hem" works too; speech recognition also writes that as hey Ham, he Ham, hey him, hey Hum …
const HEM = "hem|ham|hum|hemm?|hems|him|hymn|hm+|hemp|ham's|hem's|hen|m|hemsingh";
const WAKE = new RegExp(`(?:^|[^a-z'])(?:(?:hey|hay|hei|heya|heyy+)(?![a-z'])(?:[ ,.!-]+(?:hey|hay|${HEM})(?![a-z']))*|(?:he|hi|hello|ok|okay)[ ,.!-]+(?:hem|ham|hemm|hems|hemp|hymn)(?![a-z'])|(?:heyhem|heyham|hayhem|mayhem)(?![a-z']))[ ,.!?-]*`, "gi");
// Where the words after the last "Hey" start; -1: it wasn't said
export const wakeAt = (text) => { let at = -1; for (const m of text.matchAll(WAKE)) at = m.index + m[0].length; return at; };

// "Hey" was written as another word ("he skip this topic", "hi stop", "who Hem go back"). These are normal words too, so only a whole, clear command counts
const WEAK = /(?:^|\s)(?:(?:he|hi)[ ,.!-]*(?:hem|ham)(?=[a-z]{2,})|who[ ,.!-]+(?:hem|ham|him)[ ,.!-]+|(?:he|hi|hello|eh|ay|aye|arey)[ ,.!-]+(?:(?:have|i'm|i am|am|hand|and|then|him|hum|hen|end|en)[ ,.!-]+)?|(?:jai|jay|jaya)[ -]*(?:hind|bheem|bhim|him|hem)[ ,.!-]+|(?:him|hem) (?:him|hem)[ ,.!-]+)/gi;
export const weakAt = (text) => { if (/^\W*(?:he|hi)\W*$/i.test(text)) return text.length;      // only "Hey", then you wait
  for (const m of text.matchAll(WEAK)) { const at = m.index + m[0].length; if (/^\W*$/.test(text.slice(0, m.index)) && plain(text.slice(at))) return at; } return -1; };
// A whole command and nothing else
export const plain = (text) => {
  const n = text.trim().split(/\s+/).length, c = n < 10 && understand(text);
  if (c && c.do === "press") return /^\W*(?:click|press|tap)(?: on)?(?: number)? \S+\W*$/i.test(text) ? c : null;
  if (!c || c.own || c.rest || c.or || /^(nothing|note|knew|sleepy|guess|finish)$/.test(c.do) || /^\W*(?:yes|yeah|no|ok|okay|enough|that's enough|find|look)\b/i.test(text) || /^\W*(?:\w+ )?minutes?\W*$/i.test(text)) return null;
  if (n < 6 && c.do === "lesson" && /^\W*(?:open|go to|play|start) /i.test(text)) return c;
  // Other people talk too: the small model must be sure that it is a command, and the same one
  const b = think(text); if (b && (b[0].p < 0.75 || b[0].label === "none" || b[0].label !== "stop" && !alike(command(b[0].label), c))) return null;
  return c.do !== "search" || /^\W*search for /i.test(text) ? c : null;
};

const TO = { to: 2, too: 2, for: 4, fore: 4, won: 1, tree: 3, ate: 8, free: 3 };      // only right after "lesson"
const num = (w) => said(w) || TO[w] || null;
const N = "(\\d+|" + Object.keys(NUM).join("|") + ")";
const nice = (s) => s.trim().replace(/^(?:the|a|an|about|word|words|term|topic|chapter|section|page|lesson) (?=\S)/, "").replace(/ (?:topic|chapter|section|page|lesson|please)$/, "").trim();
export const clean = (s) => ` ${s} `.toLowerCase().replace(/[“”"?!,;:]|\.(?=\s)/g, " ").replace(/['’]/g, "'").replace(/\s+/g, " ")
  .replace(/ (do|did|does|ca|is|are|was|wo|would|should|could)nt(?= )/g, " $1n't").replace(/ (what|that|it|let|where|who)s(?= )/g, (x, a) => (a === "it" || a === "let" ? x.replace("s", "'s") : ` ${a}'s`)).replace(/ im(?= )/g, " i'm")
  // Words that are often heard wrongly
  .replace(/^ (?:hey |he |hi )?(?:paul|fauj|paws|pose|cause|pours|poise) $/, " pause ")
  .replace(/ (?:allison|alison|listen|lessen|leson|less than|a lesson) (?=(?:number )?(?:\d|one\b|two\b|three\b|four\b|five\b|six\b|seven\b|eight\b|nine\b|ten\b|(?:to|too|tree|free|for|ate) $))/, " lesson ").replace(/ as{1,2}(?= )/g, (x) => (x.length > 3 ? "s" : x)).replace(/^ (?:cause|paws|pose|boss|pos|pass|falls?|false|force) $/, " pause ")
  .replace(/^ (?:what's|what is|what|which) (?=the (?:film|movie|video) $)/, " watch ")
  .replace(/^ (?:who is|who's|quiz to|quick|whiz|which) me $/, " quiz me ")
  .replace(/^ (?:slow her|slova|slow a|slow up|slow our|so low|so|server) $/, " slower ").replace(/^ highlighte?rs? (?:this |that )?$/, " highlight this ")
  .replace(/^ (?:(?:please|kindly|okay|ok|now|and|so|then|well|um|uh|hmm|pls|hey|hi|hello|arey|yaar|bhai|the|maybe|also|you can|you should|i said|i say|i am saying|can you|could you|would you|will you|can we|let's|let us|i want to|i want you to|i'd like to|i would like to|just) )+/, " ").replace(/ (?:please|for me|right now|now|thanks|thank you)(?= $)/g, "").trim();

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
  [/^(?:play |read |speak |back |go |at |set |the |to |back to )*normal(?: speed)?$/, () => ["speed", { to: 1 }]],
  [/^(?:(?:set |change |put |make )?(?:the )?speed (?:to |at )?|(?:play |read )?at )?(\d(?:\.\d+)?|one|two|half|one and a half|one point \w+|1 1\/2)(?: ?x| times)?(?: speed)?$/, (m, t) => (/speed|x\b|times|^at /.test(t) ? ["speed", { to: /^\d/.test(m[1]) && !/ /.test(m[1]) ? +m[1] : m[1] === "half" ? 0.5 : /half|1\/2/.test(m[1]) ? 1.5 : /point/.test(m[1]) ? 1 + (NUM[m[1].split(" ").pop()] || 0) / 10 : NUM[m[1]] }] : null)],
  // Seconds and minutes
  [new RegExp(`^(?:go |skip |jump |move |rewind |take me )*(back(?:wards?)?|rewind|forwards?|ahead|skip)?(?: by)? ?${N} (second|minute)s?(?: (back(?:wards?)?|forwards?|ahead))?$`), (m, t) => ["skip", { by: num(m[2]) * (m[3] === "minute" ? 60 : 1) * (/back|rewind/.test(t) ? -1 : 1) }]],
  [/^(?:go |jump |skip |move )*(?:back|rewind|back) (?:a )?(?:little|bit|few seconds)(?: bit)?$|^rewind$|^(?:say (?:that|it|this) again|what did you (?:just )?say|(?:i beg your )?pardon|come again|what was that)$/, () => ["skip", { by: -10, again: true }]],
  [/^(?:fast )?forward$|^(?:skip|go|jump) (?:ahead|forward) a (?:little|bit)$|^(?:skip|jump) (?:ahead|forward)$/, () => ["skip", { by: 10 }]],
  [/^(?:(?:go|move|jump|skip|come|take me|bring me|get me)(?: \w+)? to|open|play|start) (?:the )?(?:very )?(?:last|final) lesson$/, () => ["lesson", { last: true }]],
  [/^(?:(?:go|move|jump|skip|come|take me|bring me|get me)(?: \w+)? to|open|play|start) (?:the )?(?:very )?(?:last|final) (?:part|topic|section|lesson) (?:of|in) (?:this|the) (?:chapter|page)$/, () => ["lesson", { last: true }]],
  [/^(?:go|move|jump|skip|come|take me|bring me|get me|scroll)(?: \w+)? to (?:the )?(?:chapter |final |last )?(summary|conclusion)$/, (m) => ["open", { q: m[1], or: { do: "recap" } }]],
  // Questions of the lesson
  [/^(?:show|tell|give|read|what is|what's)(?: me)?(?: the)? answer$/, () => ["answer"]],
  [/^(?:i (?:knew|know) (?:it|that|this)|got it|i got it|i was right|yes i knew it)$/, () => ["knew", { yes: true }]],
  [/^(?:not yet|i (?:didn't|did not|don't) know(?: (?:it|that|this))?|i was wrong)$/, () => ["knew", { yes: false }]],
  [/^(?:ask me|quiz me|test me|give me a question|question|ask me (?:a|the) question)$/, () => ["quiz"]],
  // Small conversations
  [/^(?:interview me|(?:start|do|take|begin|give me|give|have|conduct)(?: me)?(?: an?| the| my)? (?:mock |voice |short |quick )*interview(?: with me| now| of me)?|(?:be|act as|act like)(?: my| an?) interviewer|ask me (?:some |an? |the )?interview questions?|practi[sc]e(?: an?| my| the)? interview(?: with me)?|(?:take|check) my interview(?: preparation)?)$/, () => ["interview"]],
  [/^(?:(?:show(?: me)?|which|what are|tell me)(?: the| my| all)? )?(?:missed questions|questions? (?:that )?(?:you|which you|u) (?:could not|couldn't|can't|cannot|did not|didn't) (?:answer|know))$|^what (?:could you not|couldn't you) answer$/, () => ["missed"]],
  [/^(?:ask me (?:about|again)? ?(?:yesterday|what i asked(?: .*)?|the old (?:topics?|questions?))|what did i ask(?: you)?(?: yesterday| before| last time)?|(?:let's )?(?:revise|review|revision)(?: (?:what i (?:asked|learned|learnt)|yesterday|my (?:topics|questions)|old topics|with me).*)?|do i (?:still )?remember)$/, () => ["review"]],
  [/^(?:in )?(?:which|what) (?:chapter|page)(?: (?:should i (?:read|open)|do i (?:read|open|need)|is there))? ?(?:explains?|teach(?:es)?|is (?:about|for|on)|has|covers?|tells?(?: me)? about|talks? about|describes?|for|to learn|about)(?: the)? (?!this|it$|that$|me$)(.+)$/, (m) => ["chap", { q: nice(m[1]) }]],
  [/^(?:where (?:can i|do i|will i) (?:learn|read|find)(?: more)?(?: about)?)(?: the)? (?!this$|it$|that$)(.+)$/, (m) => ["chap", { q: nice(m[1]) }]],
  [/^(?:teach|train|coach)(?: me)?(?: (?:this|it|that|more|now|something|this one))?$|^(?:let's |i want to )?(?:talk|discuss)(?: with me)?(?: about (?:it|this|that))?$|^help me (?:to )?(?:understand|learn)(?: (?:this|it|that))?$/, () => ["teach", { q: "" }]],
  [/^(?:teach(?: me)?(?: about| on)?|train me (?:on|in)|coach me (?:on|in)|help me (?:to )?(?:understand|learn)(?: about)?|make me understand|let's (?:learn|discuss|talk about|understand)(?: about)?|(?:talk|discuss)(?: with me| to me)? about|i want to (?:discuss|talk about|understand))(?: the| what is)? (?!this\b|it$|that$)(.+?)(?: with me| step by step| slowly| properly)?$/, (m) => ["teach", { q: nice(m[1]) }]],
  // Help with understanding
  [/^(?:give|tell|show)?(?: me)? ?(?:an?|one|another|one more|some)? ?(?:real |daily life |everyday |simple )*(?:life )?examples?$|^for example$/, () => ["example"]],
  [/^(?:recap|quick recap|(?:play|give me|read)(?: me)? (?:the |a )?(?:quick )?(?:recap|summary)|summari[sz]e(?: (?:this|it|the chapter))?|what did (?:we|i) learn)$/, () => ["recap"]],
  // Where am I, how long
  [/^(?:where am i|which (?:lesson|topic|chapter) is this|what(?:'s| is) this (?:lesson|topic|chapter)?|what are we (?:reading|learning))$/, () => ["where"]],
  [/^(?:how (?:much|long)(?: more)?(?: time)?(?: is| do we have| do i have| to go| until the end| will (?:it|this) take)*(?: left| remaining)?(?: .*)?|time left|how many (?:minutes|lessons)(?: are)?(?: left)?|what(?:'s| is) (?:the time left|my progress)|my progress)$/, () => ["left"]],
  // Lessons and chapters
  [new RegExp(`^(?:open|go to|start|play|show|read|take me to|jump to|move to|change to|i want)?(?: me)?(?: the)? ?(?:lesson|part)(?: number)? (\\d+|${Object.keys(NUM).concat(Object.keys(TO)).join("|")})$`), (m) => ["lesson", { k: num(m[1]) }]],
  [new RegExp(`^(?:open|go to|start|play|show)?(?: me)?(?: the)? ?${N}(?:st|nd|rd|th)? lesson$`), (m) => ["lesson", { k: num(m[1]) }]],
  [/^(?:go to |open |start |play |skip to |move to )?(?:the )?(next|previous|last) lesson$/, (m) => ["lesson", { by: m[1] === "next" ? 1 : -1 }]],
  [/^(?:go to |open |start |play |skip to |move to )?(?:the )?(next|previous|last) (chapter|page)$/, (m) => (m[1] !== "next" && m[2] === "page" ? ["back", {}] : ["chapter", { by: m[1] === "next" ? 1 : -1 }])],
  [/^skip (?:this |the )?lesson$/, () => ["lesson", { by: 1 }]],
  [/^(?:repeat|restart|replay)(?: this| the)? lesson(?: again| over)?$|^(?:start|read|play)(?: this| the)? lesson (?:again|over)$|^(?:start (?:again|over|from the (?:beginning|start|top))|from the (?:beginning|start)|restart)$/, () => ["lesson", { by: 0 }]],
  [/^(?:skip|next)(?: (?:this|the|to the next|that|it|to next))?(?: (?:topic|part|section|one|heading))?$|^(?:go to |play |move to |jump to |skip to )?(?:the )?next(?: (?:topic|part|section|one))?$|^move on$|^change (?:the |this )?topic$/, () => ["part", { by: 1 }]],
  [/^(?:repeat|replay|restart|read|play)(?: this| the| that)? (?:topic|part|section)(?: again)?$|^(?:start|read) (?:this )?(?:topic|part|section) (?:again|over)$/, () => ["part", { by: 0 }]],
  [/^(?:rewind(?: this| the)? (?:topic|part|section))$/, () => ["part", { by: 0 }]],
  [/^(?:go to |play |move to )?(?:the )?(?:previous|last)(?: (?:topic|part|section|one))?$|^(?:go )?back (?:one|a) (?:topic|part|section)$/, () => ["part", { by: -1 }]],
  [/^(?:go )?back(?: to (?:the )?(?:results?|last page|previous page|lesson|story|where i was))?$|^go back$/, (m, t) => ["back", { page: / to /.test(t) }]],
  // Play
  [/^(?:pause|wait|hold on|one moment|(?:just )?a (?:moment|second|minute)|wait a (?:moment|second|minute)|stop (?:for )?a (?:moment|minute|second))$/, () => ["pause"]],
  [/^(?:stop|stop (?:it|reading|playing|the lesson|speaking|talking)|enough|that's enough)$/, () => ["stop"]],
  [/^(?:play|continue|resume|go on|carry on|keep going|start|start reading|read|read (?:it|this|to me|aloud)|play (?:it|the lesson|this)|listen|i(?:'m| am) back|yes)$/, () => ["play"]],
  // Who helps, voices, sound
  [/^(?:(?:turn|switch) (on|off) (?:the )?(student|keywords?|explanations?|explain(?:er)?)|(?:the )?(student|keywords?|explanations?|explain(?:er)?) (on|off)|(no|hide|mute|without|show|with) (?:the )?(student|keywords?|explanations?|explain(?:er)?))$/, (m) => { const who = m[2] || m[3] || m[6]; return ["who", { who: who[0] === "s" ? "talk" : who[0] === "k" ? "key" : "ex", on: m[1] ? m[1] === "on" : m[4] ? m[4] === "on" : /show|with$/.test(m[5]) }]; }],
  [/^(?:(?:please )?(?:explain|speak|talk|teach|tell)(?: (?:it|this|that|me|to me|everything))?(?: also| again)? |(?:change|switch|go|turn)(?: (?:it|the language|the explanations?|explanations?|the explainer))? (?:to |back to |into )|use |i (?:want|need|like|prefer) (?:it )?)?(?:in )?(?:only )?(hinglish|hindi|english|both(?: languages?)?|(?:english|hinglish|hindi) and (?:english|hinglish|hindi))(?: only| please| language| mode)?$/, (m) => ["language", { l: / and |both/.test(m[1]) ? "both" : m[1][0] === "h" ? "hi" : "en" }]],
  [/^(?:turn |switch )?(on|off)(?: the)? (hinglish|hindi|english)$|^(?:turn |switch )?(?:the )?(hinglish|hindi|english) (on|off)$/, (m) => ["language", { l: (m[2] || m[3])[0] === "h" ? "hi" : "en", on: (m[1] || m[4]) === "on" }]],
  [/^(?:change|switch|another|a different|different|next|use another)(?: the| your)? voice$|^(?:use |play |read with )?(?:a |the )?(woman|women|female|man|men|male)(?:'s)?(?: voice)?$/, (m) => ["voice", { sort: !m[1] ? "" : /^(wom|fem)/.test(m[1]) ? "f" : "m" }]],
  [/^(?:show |open )?(?:me )?(?:the )?voices?(?: settings)?$/, () => ["voices"]],
  // The film and pictures
  [/^(?:watch|play|start|show|open)(?: me)?(?: the| a)? (?:film|movie|video)$/, () => ["film"]],
  [/^(?:close|exit|leave|stop)(?: the)? (?:film|movie|video|picture|diagram|image|window|list|help)$|^close$|^exit$/, (m, t) => ["close", { menu: /menu/.test(t) }]],
  [/^(?:enlarge|zoom|open|show|make|expand)(?: me)?(?: the| this| that)? (?:picture|diagram|image|drawing|figure)(?: bigger| larger| full screen)?$|^(?:enlarge|full screen|show (?:me )?the picture)$/, () => ["picture"]],
  [/^(?:zoom in|bigger|make it bigger|larger)$/, () => ["zoom", { by: 1 }]], [/^(?:zoom out|smaller|make it smaller)$/, () => ["zoom", { by: -1 }]],
  [/^(?:please )?(?:(?:explain|read|describe|teach|show)(?: me| to me)?|(?:walk|take|go)(?: me)? through|go over|help me (?:to )?(?:understand|read)|i (?:don't|do not|can't|cannot|didn't) (?:understand|get|read)|tell me about) (?:how to read )?(?:the |this |that |these )?(?:above |last |whole )?(?:code|program|script|query|lines of code|code block|yaml|lines|config(?:uration)?)(?: (?:to me|for me|line by line|step by step|again|works?|please))*$|^(?:what (?:does|do|is|are)|how (?:does|do|is|to read)) (?:the |this |that |these )?(?:code|program|script|query|lines|code block)(?: (?:do|does|doing|mean|means|for|work|works|about))?$/, () => ["explain", { code: true }]],
  [/^(?:show |go to |play )?(?:me )?(?:the )?(next|previous|last) step(?: (?:of|in) the (?:picture|animation|code))?$|^(?:one )?step (back|forward)$/, (m) => ["scene", { by: /next|forward/.test(m[1] || m[2]) ? 1 : -1 }]],
  [/^(?:(?:show|play|start|turn on|switch on|open|give)(?: me)?(?: the| a| in)? ?(?:moving (?:picture|pictures|drawing|diagram)|animations?|3 ?d(?: (?:picture|view|animation))?|three d(?: (?:picture|view))?)|(?:animate|move)(?: the| this| it)?(?: (?:picture|diagram|drawing))?)$/, () => ["scene", { on: true }]],
  [/^(?:(?:hide|stop|turn off|switch off|close|no)(?: the)? ?(?:moving (?:picture|pictures|drawing|diagram)|animations?|3 ?d(?: (?:picture|view|animation))?|three d)|(?:show|give)(?: me)?(?: the)? (?:flat|normal|simple|2 ?d|two d|original) (?:drawing|picture|diagram|one|view))$/, () => ["scene", { on: false }]],
  [/^(?:explain|read|describe)(?: me)? (?:the |this )?(?:picture|diagram|image|drawing|figure)$/, () => ["explain", { fig: true }]],
  // The page
  [/^(?:scroll |go |jump )?(?:back )?to (?:the )?(top|bottom|end)(?: of (?:the )?page)?$/, (m) => ["scroll", { to: m[1] === "top" ? 0 : 1 }]],
  [/^(?:(?:switch|change|turn on|go|use|set)(?: it| the)?(?: to)? )?(?:the )?(dark|light|night|day)(?: (?:mode|theme|colou?rs?))?(?: on)?$/, (m) => ["theme", { dark: /dark|night/.test(m[1]) }]],
  [/^(?:switch|change)(?: the)? (?:theme|colou?rs?)$/, () => ["theme"]],
  [/^(show|open|hide|close)(?: me)?(?: the)?(?: left)? (?:menu|lessons|list of lessons|all lessons|side ?bar)$|^(?:(menu))$/, (m) => ["menu", { on: !/hide|close/.test(m[1] || "") }]],
  [/^(?:focus(?: view| mode)?(?: on)?|full page)$/, () => ["focus", { on: true }]], [/^(?:focus(?: view| mode)? off|(?:leave|exit|close|stop)(?: the)? focus(?: view| mode)?)$/, () => ["focus", { on: false }]],
  // Breaks
  [/^(?:please )?(?:keep me awake|don't let me sleep|(?:turn |switch )?(?:on )?(?:the )?(?:keep me )?awake(?: mode)?(?: on)?)$/, () => ["awake", { on: true }]],
  [/^(?:(?:turn|switch) off (?:the )?(?:keep me )?awake(?: mode)?|(?:keep me )?awake(?: mode)? off|stop asking(?: me)?(?: questions)?|(?:stop|no)(?: more| the)? questions)$/, () => ["awake", { on: false }]],
  [/^(?:i(?:'m| am) (?:so |very |a bit |feeling )*(?:sleepy|tired|bored)|wake me up)$/, () => ["sleepy"]],
  [/^(?:(?:i need |take |start |have |time for )?a (?:short )?(?:break|walk)|break|break time)$/, () => ["rest"]],
  // Other pages
  [/^(?:go |open |take me |show )*(?:to )?(?:the )?(home|home page|start page|my learning|practi[sc]e(?: today)?|interviews?|mock interviews?|labs?)$/, (m) => ["page", { to: /home|start/.test(m[1]) ? "" : /my/.test(m[1]) ? "me" : /pract/.test(m[1]) ? "practise" : /inter/.test(m[1]) ? "mock" : "labs", name: m[1] }]],
  // Search, and its results
  [new RegExp(`^(?:open|show|go to|take|choose|play|read)(?: me)?(?: the)? (?:(?:result|number|one|link)(?: number)? )?${N}(?:st|nd|rd|th)?(?: (?:one|result|link|page))?$`), (m) => ["result", { k: num(m[1]) }]],
  [new RegExp(`^(?:the )?(first|second|third|fourth|fifth|sixth)(?: (?:one|result|link|page))?$`), (m) => ["result", { k: num(m[1]) }]],
  [/^(?:open |go to |start |play |read )?(?:the )?chapter(?: number)? (\d+|[a-z]+)$/, (m) => (num(m[1]) ? ["chapter", { k: num(m[1]) }] : null)],
  [/^(?:(?:click|press|tap|select|choose|push|hit)(?: on)?|number)(?: the)?(?: button| link| number)* (\d+|[a-z]+)$/, (m) => (num(m[1]) ? ["press", { k: num(m[1]) }] : null)],
  [/^(?:more|some more|(?:a )?(?:little|bit)(?: bit)? more|even more|more please)$/, () => ["more"]], [/^(?:less|(?:a )?(?:little|bit) less)$/, () => ["more", { back: true }]],
];
// After the meaning: a sentence with a free name inside
const LATE = [
  [/^(?:search|find|look|google)(?: (?:for|up|about|me|the|lab|some|new|topic|word))* (.+)$/, (m) => ["search", { q: nice(m[1]) }]],
  [/^(?:search|find)$/, () => ["search", { q: "" }]],
  [/^(?:click|press|tap|select|choose|push|hit)(?: on)?(?: the)? (.+?)(?: button| link| tab)?$/, (m) => (m[1].split(" ").length < 5 ? ["press", { q: m[1] }] : null)],
  [/^(?:what(?:'s| is| are| does)|who(?:'s| is| are)|define|meaning of|the meaning of|what do you mean by|explain|tell me (?:more )?about|teach me(?: about)?)(?: the meaning of| meant by)? (.+?)(?: mean| means| again)?$/, (m) => ["what", { q: nice(m[1]) }]],
  [/^(?:open|go to|go back to|jump to|skip to|move to|take me to|show(?: me)?|start|play|read|change(?: the)? topic to|change to|switch to|i want to (?:learn|read|hear)(?: about)?|learn(?: about)?)(?: the)? (.+)$/, (m) => ["open", { q: nice(m[1]) }]],
];
// The words, and other ways they may have been heard: the best guess first
// Names on the open page: "go to the summary" opens the heading Summary and doesn't play a summary
let names = () => [];
export const useNames = (f) => { names = f; };
const rule = (list, t) => { for (const [re, f] of list) { const m = t.match(re), r = m && f(m, t); if (r) return { do: r[0], ...(r[1] || {}), heard: t }; } return null; };
// "skip everything and move to the summary of this chapter" -> "move to the summary"
const LEAD = /^.{0,30}?\b(?:skip|leave|forget|ignore|drop|stop) (?:(?:every ?thing|all(?: (?:this|that|these|those))?|the rest|the others?|rest|it|this|that)(?: of (?:this|it|that|them))?(?: (?:else|now|here|part|thing|things|stuff))?)(?:,? and then|,? and|,? then|,) (?:just |please |directly |straight |now )*(?=(?:go|move|jump|skip|come|take|bring|open|read|show|start|play|get|begin|quiz|explain|give|tell)\b)/i;
const HERE = /(\b(?:go|move|jump|skip|come|take me|bring me|get me|open|show(?: me)?|read|start|play|scroll)\b.* )(?:of|in|for|from) (?:this|the|that) (?:whole |full |current )?(?:chapter|lesson|page|tutorial|course)\b\s*[.?!]?\s*$/i;
const trim = (raw) => { let s = raw.trim().replace(LEAD, ""); const m = HERE.exec(s), k = m && m[1].trim(); if (k && !/\b(?:top|end|start|beginning|bottom|last|first|part|rest|name|quiz|recap)$/i.test(k)) s = k; return s; };
const named = (t) => { const m = /^(?:open|go to|take me to|jump to|move to|show(?: me)?|read|play|start|switch to)(?: the)? (.+)$/.exec(t); return m && names().some((n) => flat(n) === flat(m[1]) || flat(n) === flat("the " + m[1]) || flat(clean(n)) === flat(m[1])) ? { do: "open", q: m[1], heard: t } : null; };
// "my boss is here so stop reading": the reason hides the command, so the parts are looked at too
const parts = (t) => { const p = t.split(/ (?:so|because|but|hence|since|therefore|as i|as my) /).map((x) => x.trim()).filter((x) => x.includes(" ") || x.length > 3); return p.length > 1 ? p.reverse() : []; };
const mind = (raw, t) => {
  const b = think(raw); if (!b || (b[0].p >= 0.55 && b[0].label !== "none")) return b;
  for (const x of [t, ...parts(t)]) { const c = x !== raw && think(clean(x) || x); if (c && c[0].label !== "none" && c[0].p >= (x === t ? 0.55 : 0.75)) { c.part = x; return c; } }
  return b;
};
// The small language model knows sentences that nobody wrote down (js/voice/brain.js). Rules first: they know numbers and names exactly
const FREE = /^(open|search|what)$/;
const alike = (a, b) => a && b && a.do === b.do && (a.do === "scroll" ? (a.to ?? null) === (b.to ?? null) && Math.sign(a.by || 0) === Math.sign(b.by || 0) : /^(speed|volume|part|block|lesson|chapter)$/.test(a.do) ? Math.sign(a.by || 0) === Math.sign(b.by || 0) && (a.to ?? null) === (b.to ?? null) : (a.on ?? null) === (b.on ?? null) && (a.who ?? null) === (b.who ?? null) && (a.dark ?? null) === (b.dark ?? null) && !a.fig === !b.fig);
const single = (t, raw = t) => {
  const c = named(t) || rule(RULES, t); if (c) return c;
  const m = meaning(t), b = mind(raw, t), l = rule(LATE, b && b.part || t);
  if (l && l.do === "press" || m && !m.rest && /\b(?:don't|do not|never|not)\b/.test(t) && !(b && b[0].p > 0.95)) return l && l.do === "press" ? l : m;
  if (b && b[0].p >= 0.55) {
    const w = b[0].label, p = b[0].p;
    if (FREE.test(w)) { if (l) return l.do === w || l.do !== "press" ? { ...l, ...(m && !m.rest ? { or: m } : {}) } : l; if (!m) { const q = topic(b.part || t); return q ? { do: w === "what" ? "what" : "search", q, heard: t } : null; } }
    else if (w === "none") return m && !m.rest && p < 0.9 ? m : null;
    else if (m && !m.rest && p < 0.66 && !alike(m, command(w))) return m;
    else { const x = command(w); return alike(m, x) ? { ...m, own: !!m.rest, rest: 0, p } : { ...x, heard: t, p, own: true }; }
  }
  if (m && !m.rest) return m;
  if (l) return m ? { ...l, or: m } : l;                  // or: when there is no such name
  if (b && b[0].p >= 0.3 && !/^(none|open|search|what)$/.test(b[0].label)) return { do: "guess", c: { ...command(b[0].label), heard: t }, heard: t };
  return m && m.rest === 1 && m.ideas > 1 ? m : null;
};
// The name inside a long sentence: "i want to read something about kafka" -> kafka
const topic = (t) => { const m = /(?:about|for|of|on|to|open|find|search|called|named|is|are) ((?:(?!(?:about|for|on|called|named)\b)\S+ ?){1,5})$/.exec(t); return m ? nice(m[1]) : ""; };
// "go to the pattern map and start playing": two or three commands, when each of them is clear
const several = (t) => {
  // The name itself may have an "and": "take me to plan and scaling and start playing"
  for (const m of t.matchAll(/ (?:and then|after that|then|and also|and) /g)) { const a = named(t.slice(0, m.index)), b = a && single(clean(t.slice(m.index + m[0].length))); if (b && !b.or && !/^(note|nothing|guess|open)$/.test(b.do)) return { ...a, heard: t, then: [b] }; }
  const ps = t.split(/ (?:and then|after that|then|and also|and) /).map((x) => clean(x)).filter(Boolean); if (ps.length < 2 || ps.length > 3) return null;
  const cs = ps.map((x) => single(x)); if (cs.some((c) => !c || c.or || /^(note|nothing|guess)$/.test(c.do))) return null;
  const list = cs.filter((c, k) => !k || c.do !== cs[k - 1].do || c.q !== cs[k - 1].q || c.by !== cs[k - 1].by);
  return { ...list[0], heard: t, ...(list.length > 1 ? { then: list.slice(1) } : {}) };
};
export const understand = (...said) => {
  const heard = said.map(trim);
  const ts = heard.map((raw) => [clean(raw), raw]).filter((x) => x[0]); let maybe = null;
  for (const [t] of ts) { const c = named(t) || rule(RULES, t); if (c) return c; }
  for (const [t, raw] of ts) { const c = several(t) || single(t, raw); if (c && c.do !== "guess") return c; maybe = maybe || c; }
  // Not sure: the page asks "Did you mean …?"
  if (maybe) return maybe;
  for (const [t, raw] of ts) { const b = mind(raw, t), m = meaning(t); if (m && m.rest <= m.ideas && !(b && b[0].label === "none" && b[0].p > 0.6)) return { do: "guess", c: m, heard: t }; }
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
