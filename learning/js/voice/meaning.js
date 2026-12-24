/* Voice control: the meaning of a sentence. People say one thing in many ways ("the start the playing", "yaar this is too fast"),
   so each word becomes an idea (START, SLOW, SECTION ...), words without a meaning are dropped, and the ideas together say what to do.
   New words go into WORDS. How to add more: the skill voice-commands. No page and no microphone here, so it can be tested alone */

export const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6 };
export const num = (w) => (w == null ? null : /^\d+$/.test(w) ? +w : NUM[w] || null);

// An idea and the words for it, also a few Hindi words. Longer groups of words stand before single words, because the first one wins
const WORDS = [
  // Whole sayings
  ["MICOFF", "(?:do not|don't|stop) (?:listen(?:ing)?|hear(?:ing)?)(?: to)?(?: me)?(?: now)?"],
  ["UNDO", "cancel (?:that|this|it)|(?:reverse|revert)(?: (?:that|this|it|what you (?:just )?did))?|(?:i )?(?:do not|don't|did not|didn't) mean (?:that|this|it)|(?:that(?:'s| is| was) |by )?(?:a )?mistake|(?:make it |put it |bring it )?(?:back )?(?:like|as|how) (?:it was )?before|not that(?: one)?|take (?:it|that) back"],
  ["LIGHT", "too dark(?: to (?:read|see))?"], ["DARK", "too bright|(?:switch|turn) off the lights?"],
  ["BACK", "(?:go(?:ing)? |take me |come |return )?(?:back )?(?:to )?(?:from )?(?:the (?:page|place|one) )?(?:where|which|that|what) (?:i|we) (?:was|were|came|come)(?: (?:from|before|earlier|seeing|reading|on|at))*|(?:go )?(?:back )?(?:to )?(?:the |my )?(?:previous|last|earlier) (?:place|page|screen)"],
  ["EXPLAIN", "help me (?:to )?(?:understand|with this)|(?:what (?:does|do|is)|what's) (?:this|that|it)(?: (?:mean|means|meaning))|(?:what is |what's )?the meaning of (?:this|that|it)|make (?:it|this|that) (?:more |very )?(?:simple|simpler|easy|easier|clear)|like i(?:'m| am) (?:new|a (?:child|kid|beginner)|five)(?: to this)?|(?:went |going |gone )?over my head|(?:in |with )?(?:more |very )?(?:easy|easier|simple|simpler) (?:words?|language|way|english)|walk me through"],
  ["LOUD", "(?:sound|voice|volume|audio) (?:is |level is )*(?:very |too |so |quite )*(?:low|less|soft|small|slow)(?: (?:please )?(?:increase|raise) (?:it|that))?|raise (?:your|the) voice|not (?:hearing|audible|able to hear)(?: (?:you|it|properly|clearly))*|(?:make |increase )?(?:the |your )?(?:sound|voice|volume) (?:more|higher|louder|high)"],
  ["SOFT", "(?:sound|voice|volume|audio) (?:is |level is )*(?:very |too |so |quite )*(?:high|loud)(?: (?:please )?(?:reduce|decrease|lower) (?:it|that))?|(?:lower|drop) (?:your|the) voice|(?:do not|don't|stop) shout(?:ing)?|(?:in |with )?(?:a )?low(?:er)? (?:voice|volume|sound)|(?:decrease|reduce|less) (?:the )?loudness|(?:make )?(?:the |your )?(?:sound|voice|volume) (?:less|lower|lesser|softer|down)"],
  ["AUTO", "(?:keep (?:on )?)?mov(?:e|ing) (?:the )?(?:page|screen) (?:down )?(?:slowly|automatically|by itself|on its own)(?: (?:slowly|automatically|by itself|on its own))*|scroll(?:ing)? (?:down |the page )*(?:on its own)"],
  ["TOP", "(?:scroll |move |go |take me )?(?:fully|all the way|completely|right) up|(?:go to |to )?(?:the )?(?:very )?(?:start(?:ing)?|beginning|top) of (?:the |this )?(?:page|screen)|(?:the |to )*very top"],
  ["BOTTOM", "(?:scroll |move |go |take me )?(?:fully|all the way|completely|right) down|(?:the )?last part of (?:the |this )?page|(?:to )?where (?:the |this )?page (?:ends|finishes|stops)|(?:the |to )*very (?:bottom|end)(?: of (?:the |this )?page)?"],
  ["RESTART", "(?:start )?all over(?: again)?|(?:(?:go |back |from |to )*(?:the )?(?:very )?(?:starting|beginning|start|first))(?= of (?:the |this )?(?:section|topic|lesson|chapter|part|paragraph|story))|(?:from |to )?(?:the )?very (?:start|beginning|first)|from (?:the )?(?:first|starting)"],
  ["SKIP", "(?:i )?(?:do not|don't) (?:want to |need to )?(?:read|play|need|want)(?= (?:this|the|that) (?:paragraph|section|topic|part|lesson|chapter|list|table))|(?:is )?not (?:needed|required|necessary|important|useful)"],
  ["NEXT", "(?:which |that )?(?:is |comes? |coming )*after (?:this|that|it)(?: one)?"], ["PREV", "(?:which |that )?(?:came |comes |is )*before (?:this|that|it)(?: one)?|(?:which |that )(?:came|comes) before"],
  ["STOP", "no more (?:reading|playing|talking|of this)"], ["PAUSE", "hold (?:it|this|that)(?: for (?:some|a) (?:time|while|bit))?|(?:for )?some time"],
  ["SUMMARY", "what (?:all )?(?:have |did )?(?:we|i) (?:have )?(?:learnt|learned|learn|covered|studied|cover)|(?:the )?short version|(?:the )?(?:important|main|key) (?:things|points|ideas|parts)|revise|revision"],
  ["QUIZ", "ask (?:me )?(?:a |some |one |any )?questions?|test (?:me|myself|my \\w+)|(?:take|do|start) (?:my |a |the )?(?:test|quiz|exam)|check (?:if|whether|what|how much) i (?:have )?(?:\\w+)|how much i (?:remember|know|understood)"],
  ["ANSWER", "(?:the |what is the )?(?:correct|right) (?:one|answer)|i give up(?: tell me)?|you (?:only )?(?:say|tell)(?: it| me)?$|reveal(?: it)?"],
  ["LEFT", "(?:is |are )?(?:there )?(?:a )?(?:lot |much |how much |how many )?more to go|(?:how (?:much|many) )?(?:\\w+ )?(?:i |we )?still (?:have|has|need) to (?:\\w+)|(?:how (?:much|many|long)(?: \\w+){0,3} )?(?:pending|remaining|balance)"],
  ["WHERE", "(?:tell me )?where (?:i|we) (?:am|are|have|had)(?: (?:now|reached|right now|come))?|(?:which|what) (?:lesson|topic|chapter|section|part|page) (?:i|we)(?:'m| am| are) (?:in|on|at|reading)?|what am i (?:reading|learning|listening to|hearing)|(?:the )?name of (?:this|the) (?:lesson|topic|chapter|section)|tell me (?:the |my )?current (?:topic|lesson|section|chapter)"],
  ["DONE", "(?:lesson |chapter |this )?(?:is )?over(?= |$)(?: (?:now )?tick (?:it|this))?|tick (?:it|this)|(?:i )?(?:have )?studied (?:this|it)"],
  ["TREE", "(?:the |complete |full |whole )*topics? (?:list|tree)|every (?:topic|track|chapter|course)|which all (?:topics|courses|chapters)"],
  ["NUMBERS", "(?:a )?number(?:s|ing)?(?: (?:to|on|for|of))? (?:every|each|all|the)(?: the)? (?:buttons?|things?|links?)|buttons? numbers?|numbering|say the numbers?"],
  ["KEYS", "(?:important|difficult|hard|special|key|technical) words?|(?:the )?meanings? of (?:the )?(?:keywords?|words)"],
  ["CHANGE", "(?:i )?(?:do not|don't) like"], ["CLOSE", "(?:i )?(?:do not|don't) (?:want|need)|take (?:away)|(?:take )?(?:this |that |it )?away"],
  ["WHERE", "where (?:am i|are we|is (?:it|this)|did (?:i|we) (?:stop|leave))|(?:which|what) (?:lesson|topic|chapter|section|part|page) (?:is (?:this|it)|am i (?:in|on)|are we (?:in|on))|(?:what is |what's )(?:the |my )?current (?:topic|lesson|section|chapter)|what are (?:you|we) (?:reading|learning|doing)"],
  ["LEFT", "how (?:much|long|many)(?: \\w+){0,4} (?:left|remain(?:s|ing)?|to go|is (?:it|this))|time left|remaining time|(?:when|where) (?:does|will) (?:it|this) (?:end|finish)|(?:my )?progress"],
  ["HELP", "what (?:can|could|should) (?:i|you) (?:say|do|ask)|help|commands?|options"], ["FOCUS", "focus(?:ed)?|distraction free|only the lesson"],
  ["GO", "(?:do not|don't|never) (?:stop|pause)(?: (?:it|this|reading|playing))?|keep (?:going|playing|reading|talking)|go (?:on|ahead)|carry on|chalu (?:karo|kar do|rakho)|shuru (?:karo|kar do)|(?:un|re)pause|unmute|i(?:'m| am) back"],
  ["STOP", "(?:do not|don't) (?:play|read|speak|talk|start|continue)(?: (?:it|this|anymore|any more))?|shut up|(?:be |keep |stay )?(?:quiet|silent)|cut it(?: out)?|that's enough|stop (?:the )?(?:playing|reading|talking|speaking|audio|sound|voice|lesson|chapter|music|player)|bas karo|ruk jao|ruko|rukiye|band karo"],
  ["PAUSE", "hold on|hang on|(?:just )?(?:one|a) (?:moment|second|minute|sec)(?: please)?(?=\\s*$)|give me (?:a|one) (?:moment|second|minute|sec)|ek minute|wait(?: a (?:moment|second|minute|bit|while))?"],
  ["EXPLAIN", "(?:do not|don't|didn't|did not|can't|cannot|not able to|couldn't) (?:really )?(?:understand|understood|get|follow|catch)|not (?:clear|understood|getting)|(?:too|very|so) (?:hard|difficult|complicated|complex)|makes? no sense|in (?:an? )?(?:very )?(?:simple|simpler|easy|easier|plain|other) (?:words?|english|language|way)|samajh nahi(?:n)? (?:aaya|aya|aa raha)|samjhao|samjha do"],
  ["SLOW", "too (?:fast|quick|quickly)|(?:very|so) (?:fast|quick)|slow(?:er|ly)? down|speed down|(?:reduce|decrease|lower|drop|cut) (?:the |your |a )?(?:\\w+ )?(?:speed|pace)|less (?:fast|speed)|not so fast|(?:dheere|dhire|aaram se)(?: (?:dheere|dhire|bolo|karo))?"],
  ["FAST", "too slow(?:ly)?|(?:very|so) slow(?:ly)?|speed(?:ing)?(?: it| this)? up|(?:increase|raise|more) (?:the |your )?(?:speed|pace)|hurry(?: up)?|(?:tez|jaldi)(?: (?:karo|bolo|se))?"],
  ["LOUD", "volume up|turn (?:it |the (?:volume|sound) )?up|(?:increase|raise|more) (?:the )?(?:volume|sound)|speak up|(?:can't|cannot|can not) hear(?: (?:you|it|anything))?|too (?:quiet|soft|low)"],
  ["SOFT", "volume down|turn (?:it |the (?:volume|sound) )?down|(?:decrease|reduce|lower|less) (?:the )?(?:volume|sound)|too loud|(?:so|very) loud|not so loud"],
  ["RESTART", "start (?:over|again|afresh)|(?:from|at|to) (?:the )?(?:very )?(?:beginning|start|scratch)(?: again)?|all over(?: again)?|shuru se|restart"],
  ["AGAIN", "once (?:more|again)|one more time|another time|(?:do|play|read|say|hear) (?:it|this|that) again|phir se|fir se|dobara|repeat(?:ing)?|replay(?:ing)?|re-?read|re-?play|redo|again|rewind"],
  ["HERE", "from (?:here|this (?:point|place|part|line|paragraph))|yahan se|(?:the one |what is |what's )?on (?:the |my )?screen"],
  ["SKIP", "jump over|pass over|leave (?:this|it|that)|not interested(?: in)?|(?:i )?already (?:know|knew|learned|learnt|read|heard)|i know(?= this (?:topic|section|part))|heard (?:it |this )?(?:already|before)|skip(?:ping|ped)?|omit|chhodo|chodo|aage (?:badho|jao|chalo|karo)|aage"],
  ["NEXT", "ahead|move (?:on|ahead|forward|further)|go (?:further|forward|ahead)|next|following|upcoming|forward|agla|agli"],
  ["BACK", "return|go(?:ing)? back|come back|take me back|step back|piche|peeche|wapas|back"],
  ["PREV", "previous(?:ly)?|prior|earlier|the one before|before this|before|last|pichla|pichli"],
  ["TOP", "(?:very |to the |go to |all the way )*(?:top|up to the top)(?: of (?:the )?(?:page|chapter|screen|lesson))?"],
  ["BOTTOM", "(?:very |to the |go to |all the way )*(?:bottom|end)(?: of (?:the )?(?:page|chapter|screen|lesson))?"],
  ["HOME", "main (?:menu|page|screen|site page|topics?)|home(?: ?(?:page|screen|menu))?|start(?:ing)? (?:page|screen)|front page|dashboard|landing page"],
  ["TREE", "all (?:the )?(?:topics|tracks|courses|chapters|subjects)|(?:list of|other) (?:topics|tracks|courses|subjects|chapters)|(?:change|switch|another|other) (?:the )?menu"],
  ["MENU", "(?:left |side )*(?:menu|side ?bar|panel|navigation|nav bar)|(?:list of |all (?:the )?)lessons|table of contents|contents"],
  ["NUMBERS", "(?:show |give |put |display |hide |remove )?(?:me )?(?:the |all (?:the )?)?(?:numbers|labels|what (?:can|could) i (?:click|press|tap|open)|clickable (?:things|items)|buttons)(?: on (?:the )?(?:screen|page|buttons|everything))?|what (?:can|could) i (?:click|press|tap)"],
  ["MIC", "(?:the |my |your )?(?:mic|mike|microphone)|listening(?: to me)?"],
  ["AUTO", "(?:keep|auto(?:matic(?:ally)?)?|continuous(?:ly)?|slowly|slow)[ -]?(?:on )?scroll(?:ing)?(?: (?:slowly|automatically|down|by itself|continuously))*|scroll(?:ing)? (?:the page )?(?:down )?(?:slowly|automatically|by itself|continuously)|autoscroll"],
  ["UNDO", "undo(?: (?:that|this|it))?|(?:that(?:'s| is| was) )?(?:wrong|not what i (?:said|meant|wanted))|i (?:did not|didn't) (?:say|mean|want) (?:that|this)|galat"],
  // Things on the page
  ["SUB", "(?:sub|small)[ -]?(?:sections?|topics?|headings?|parts?)|paragraphs?|para|block|portion|passage|point|list|table"],
  ["LINE", "sentences?|lines?|words?"],
  ["TOPIC", "topics?|sections?|headings?|parts?|subjects?"], ["LESSON", "lessons?"], ["CHAPTER", "chapters?|story|page|tutorial|article"],
  ["PICTURE", "pictures?|diagrams?|images?|drawings?|figures?|charts?|photos?|graph"], ["FILM", "(?:short )?films?|movies?|videos?"],
  ["VOICE", "voices?|speaker|reader"], ["SPEED", "speed|pace"], ["VOLUME", "volume"], ["SOUND", "audio|sound"],
  ["STUDENT", "students?"], ["KEYS", "keywords?|key words?"], ["EXPLAINER", "explanations?|explainer"],
  ["THEME", "theme|colou?rs?|mode|background"], ["DARK", "dark|night|black"], ["LIGHT", "lights?|day|white|bright"], 
  ["WOMAN", "wom[ae]n(?:'s)?|female|lady|girl(?:'s)?"], ["MAN", "m[ae]n(?:'s)?|male|boy(?:'s)?"],
  // Asking
  ["EXAMPLE", "samples?(?: case)?|(?:real |daily |everyday )?(?:life )?examples?|for instance|udaharan"], ["SUMMARY", "recap|summary|summari[sz]e|sum up|in short|key points|main points|what did (?:we|i) (?:just )?learn"],
  ["QUIZ", "quiz|test me|ask me(?: (?:a |some |one )?questions?)?|check (?:me|my knowledge)|questions?"], ["ANSWER", "answers?|solution"],
  ["EXPLAIN", "explain(?:ing)?|clarify|elaborate|describe|tell me more|more details?|confus(?:ed|ing)|simplify|teach me"],
  
  
  ["MARK", "(?:put )?(?:a |the )?mark(?: on)?(?: (?:this|it|that))?(?: as important)?|highlight|underline|bookmark|mark (?:this|it|that)|save (?:this|it|that)|remember (?:this|it|that)"], ["DONE", "(?:i(?:'m| am| have)? )?(?:done|finished|completed?)(?: with)?|mark (?:this |the |it |as )*(?:lesson |chapter )?(?:as )?(?:done|complete|finished|read)|finish"],
  ["SLEEPY", "(?:feeling |getting |so |very )*(?:sleepy|tired|bored|drowsy)|neend aa rahi(?: hai)?"], ["REST", "(?:short |small )?(?:break|walk|rest)"], 
  // Doing
  ["STOP", "stop(?:ped|ping)?|halt|freeze|silence|enough|mute|bas"], ["PAUSE", "paused?|wait"],
  ["CLOSE", "close|shut|exit|hide|remove|dismiss|get rid of|collapse|turn off|switch off|disable|without|no|off"],
  ["OPEN", "open(?:ing)?|go(?:ing)? (?:to|into)|take me (?:to|into)?|bring me (?:to)?|jump to|navigate to|move to|switch to|get to|visit|kholo|le chalo|go"], ["SHOW", "show|display|turn on|switch on|enable|see|view|look at|watch|dikhao|with|on"],
  ["CHANGE", "change|new|switch|another|different|other|toggle"],
  ["START", "start(?:ed|ing)?|begin(?:ning)?|play(?:ing|ed)?|read(?:ing)?|continue|resume|speak(?:ing)?|talk(?:ing)?|listen|hear|launch|run|proceed|bolo|padho|sunao"],
  ["SLOW", "slow(?:er|ly)?"], ["FAST", "fast(?:er)?|quick(?:er|ly)?"], ["LOUD", "loud(?:er|ly)?"], ["SOFT", "soft(?:er|ly)?|quieter"], ["NORMAL", "normal(?:ly)?|default|usual|regular|original"],
  ["BIG", "(?:in )?full size|zoom in|big(?:ger)?|larger?|enlarge|expand|magnify|zoom|full screen|fullscreen"], ["SMALL", "zoom out|small(?:er)?|shrink|reduce"],
  ["SCROLL", "scroll(?:ing)?|page(?= down| up)|move(?= down| up)|move the (?:screen|page)"], ["DOWN", "lower part|down(?:wards?)?|neeche|niche|below"], ["UP", "upper part|up(?:wards?)?|upar|oopar|above"],
  ["LITTLE", "(?:a |just a |only a )?(?:little|bit|slight(?:ly)?|tiny|thoda|few)(?: bit)?"], ["MUCH", "much|a lot|lots|more|way|bahut|zyada"],
  ["THIS", "this|it|that|these|current|same|here|isko|ise|yeh|ye|is"],
];
const RE = WORDS.map(([idea, w]) => [idea, new RegExp(`(?<![\\w'])(?:${w})(?![\\w'])`, "g")]);
// Words that change nothing
const EMPTY = /^(?:the|a|an|to|of|for|in|at|by|and|or|then|so|just|please|kindly|maybe|actually|basically|like|kind|sort|some|thing|things|stuff|hey|hi|hello|ok|okay|hem|well|um|uh|hmm|yes|yeah|ya|yaar|bhai|na|ji|haan|arey|are|do|does|did|can|could|would|will|shall|should|may|you|your|me|my|i|i'm|i'd|i'll|we|us|let|lets|let's|want|need|wanna|gonna|going|try|make|give|get|put|set|now|again|very|too|really|right|away|from|with|when|there|also|only|be|being|been|was|has|have|had|as|if|but|all|entire|whole|complete|completely|full|fully|particular|specific|because|since|am|karo|kar|do|hai|se|ko|ka|ki|tell|say|said|time|quickly|directly|straight|simply|think|guess|better|feel|feels|find|about|speaking|completed|jao|any|take|bring|keep|one|screen|page|site|website|left|box|window|every|each|see|which|came|come|coming|properly|clearly|aloud|once|also|who|what're|what|which|it's|you're|that's|there's|what's|today|thanks|thank|sir|ma'am|buddy|friend|dear)$/;

const TIME = /(\d+|[a-z]+) (seconds?|secs?|minutes?|mins?)\b/;
const read = (t) => {
  let s = ` ${t} `; const ideas = [];
  RE.forEach(([idea, re]) => { s = s.replace(re, (m, k) => { ideas.push([idea, m]); return " · "; }); });
  const rest = s.split(/[\s·]+/).filter((w) => w && !EMPTY.test(w));
  return { ideas: new Set(ideas.map((x) => x[0])), rest };
};
// How far on the page: the thing that was named, from small to big
const decide = (h, t) => {
  const is = (...a) => a.every((x) => h.has(x)), any = (...a) => a.some((x) => h.has(x)), off = any("CLOSE", "STOP"), big = is("LITTLE") ? 0.5 : is("MUCH") ? 2 : 1;
  const time = TIME.exec(t), n = time && num(time[1]);
  if (/^(?:what time|when|why|who|how come)\b/.test(t) && !any("LEFT", "WHERE", "EXPLAIN")) return null;
  if (is("MICOFF")) return ["micoff"];
  if (/^(?:wait|pause|hold on)\b/.test(t) && !any("SKIP", "NEXT", "UNDO")) return ["pause"];
  if (is("UNDO")) return ["undo"];
  if (is("NUMBERS")) return ["numbers", { on: !/hide|remove|\boff\b|close/.test(t) }];
  if (is("MIC")) return off ? ["micoff"] : null;
  if (is("AUTO")) return ["auto", { on: !off }];
  if (is("SCROLL") && off) return ["auto", { on: false }];
  if (n && (t.split(" ").length < 5 || any("SKIP", "NEXT", "BACK", "PREV", "AGAIN", "OPEN")) && !any("PAUSE", "REST")) return ["skip", { by: n * (/^m/.test(time[2]) ? 60 : 1) * (any("BACK", "PREV", "AGAIN") ? -1 : 1) }];
  if (is("HELP")) return ["help"];
  if (is("KEYS", "EXPLAIN") && !off) return ["who", { who: "key", on: true }];
  if (any("STUDENT", "KEYS", "EXPLAINER") && any("CLOSE", "STOP", "SHOW", "START")) return ["who", { who: is("STUDENT") ? "talk" : is("KEYS") ? "key" : "ex", on: !off }];
  // Moving the page
  if (any("DOWN", "UP") && !any("SLOW", "FAST", "LOUD", "SOFT", "SPEED")) return ["scroll", { by: (is("DOWN") ? 1 : -1) * big }];
  if (any("TOP", "BOTTOM") && !any("START", "RESTART")) return ["scroll", { to: is("TOP") ? 0 : 1 }];
  // Menus
  if (is("HOME")) return off ? ["close", { menu: true }] : ["page", { to: "", name: "home" }];
  if (is("TREE")) return ["tree"];
  if (is("MENU")) return ["menu", { on: !off }];
  // Speed and sound
  if (is("NORMAL")) return any("DARK", "LIGHT", "THEME", "PICTURE") ? null : ["speed", { to: 1 }];
  if (is("SPEED") && /\breset\b/.test(t)) return ["speed", { to: 1 }];
  if (any("SPEED", "SLOW", "FAST") && !any("LOUD", "SOFT")) { if (any("SLOW", "FAST")) return ["speed", { by: (is("SLOW") ? -1 : 1) * (is("LITTLE") ? 0.1 : is("MUCH") ? 0.3 : 0.15) }]; return null; }
  if (is("LOUD") || is("VOLUME", "UP")) return ["volume", { by: 1 }];
  if (is("SOFT") || is("VOLUME", "DOWN")) return ["volume", { by: -1 }];
  if (any("WOMAN", "MAN") && any("VOICE", "CHANGE", "START", "SHOW")) return ["voice", { sort: is("WOMAN") ? "f" : "m" }];
  if (is("VOICE")) return is("CHANGE") ? ["voice", { sort: "" }] : any("OPEN", "SHOW") ? ["voices"] : off ? ["stop"] : null;
  if (is("FOCUS")) return ["focus", { on: !off }];
  if (is("DARK", "LIGHT")) return null;
  if (is("DARK") || is("LIGHT")) return any("THEME", "CHANGE", "SHOW", "OPEN", "THIS") ? ["theme", { dark: is("DARK") !== off }] : null;
  if (is("THEME")) return is("CHANGE") ? ["theme"] : null;
  // Film and pictures
  if (is("FILM")) return off ? ["close", {}] : any("START", "SHOW", "OPEN", "AGAIN") ? ["film"] : null;
  if (is("PICTURE")) return is("EXPLAIN") || !any("OPEN", "SHOW", "BIG", "CLOSE") && /\b(?:what|tell|about|meaning|showing|understand)\b/.test(t) || is("START") ? ["explain", { fig: true }] : is("CLOSE") ? ["close", {}] : is("SMALL") && !/increase|very small|too small/.test(t) ? ["zoom", { by: -1 }] : any("BIG", "SHOW", "OPEN") || /increase/.test(t) ? ["picture"] : null;
  if (is("BIG")) return ["zoom", { by: 1 }];
  if (is("SMALL")) return ["zoom", { by: -1 }];
  // Understanding
  if (is("WHERE")) return ["where"];
  if (is("LEFT")) return ["left"];
  if (is("SLEEPY")) return ["sleepy"];
  if (is("MARK")) return any("DONE", "LESSON", "CHAPTER") || /\bas read\b/.test(t) ? ["finish"] : ["mark"];
  if (is("EXAMPLE")) return ["example"];
  if (is("ANSWER")) return off ? null : ["answer"];
  if (is("SUMMARY")) return ["recap"];
  if (is("QUIZ")) return any("NEXT", "PREV", "CLOSE") ? null : ["quiz"];
  if (is("SKIP") || is("NEXT")) return is("LINE") ? ["skip", { by: 10 }] : is("SUB") ? ["block", { by: 1 }] : is("LESSON") ? ["lesson", { by: 1 }] : is("CHAPTER") ? ["chapter", { by: 1 }] : ["part", { by: 1 }];
  if (is("EXPLAIN")) return ["explain"];
  // From the start, again, back
  if (is("RESTART")) return is("CHAPTER") ? ["whole"] : is("TOPIC") ? ["part", { by: 0 }] : is("SUB") ? ["block", { by: 0 }] : ["lesson", { by: 0 }];
  if (is("AGAIN") && /\b(?:resume|continue)\b/.test(t)) return ["play"];
  if (is("AGAIN")) return is("LINE") ? ["skip", { by: -10, again: true }] : is("CHAPTER") ? ["whole"] : is("LESSON") ? ["lesson", { by: 0 }] : is("TOPIC") ? ["part", { by: is("PREV") ? -1 : 0 }] : ["block", { by: 0 }];
  if (is("DONE")) return ["finish"];
  if (is("REST")) return ["rest"];
  if (any("PREV", "BACK") && any("SUB", "LINE", "LESSON", "TOPIC", "CHAPTER", "LITTLE")) return is("SUB") ? ["block", { by: -1 }] : is("LESSON") ? ["lesson", { by: -1 }] : is("TOPIC") ? ["part", { by: -1 }] : is("CHAPTER") ? ["chapter", { by: -1 }] : ["skip", { by: -10, again: true }];
  if (is("PREV", "BACK")) return ["part", { by: -1 }];
  if (is("BACK")) return ["back", {}];
  if (is("HERE") && any("START", "GO")) return ["read"];
  if (is("STOP", "CLOSE") && /\b(?:close|shut)\b/.test(t)) return ["close", {}];
  if (is("STOP")) return ["stop"];
  if (is("PAUSE")) return ["pause"];
  if (is("CLOSE")) return is("SOUND") ? ["stop"] : any("THIS") || h.size === 1 && /close|exit|dismiss/.test(t) ? ["close", {}] : null;
  if (any("START", "GO")) return is("SUB") ? ["block", { by: 0 }] : is("TOPIC") ? ["part", { by: 0 }] : ["play"];
  if (is("PREV") && h.size === 1) return ["part", { by: -1 }];
  return null;
};
// { do, … } when the ideas are clear. rest: words that weren't understood; many of them make it only a guess
export const meaning = (t) => {
  const { ideas, rest } = read(t.replace(TIME, (m, a) => (num(a) ? "" : m)).split(" ").filter((w, k, a) => w !== a[k - 1]).join(" "));
  const r = ideas.size ? decide(ideas, t) : null;
  // "stop stop, I got a call": the first word is enough
  const first = r && /^(?:stop|pause)$/.test(r[0]) && /^(?:stop|pause|wait|hold on)\b/.test(t);
  return r ? { do: r[0], ...(r[1] || {}), heard: t, rest: first ? 0 : rest.length, more: rest.length, ideas: ideas.size } : null;
};
