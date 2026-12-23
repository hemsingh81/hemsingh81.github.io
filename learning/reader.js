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
    [/\bCI\/CD\b/g, "C I C D"], [/\bTCP\/IP\b/g, "T C P I P"], [/\bI\/O\b/g, "I O"], [/\bRU\/s\b/g, "R U per second"], [/\b24\/7\b/g, "24 7"], [/\bpub\/sub\b/gi, "pub sub"], [/\bCh\.? (?=\d)/g, "Chapter "], [/\bpublish\/subscribe\b/gi, "publish subscribe"],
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
  const tidy = (t) => t.replace(/,\s*(?=[.,;:!?])/g, "").replace(/([.!?])["”']?\.$/, "$&").replace(/([.!?]["”'])\.$/, "$1");
  const join = (a, b) => a + (a && /^(\p{Lu}\p{Ll}+|A)\s(?!\p{Lu})/u.test(b) ? b[0].toLowerCase() + b.slice(1) : b);
  const NOT = { "can not": "can't", cannot: "can't", "will not": "won't" };
  const CHAT = [
    [/([^\s(]+)\s\(([^()]{2,90})\)/g, aside],
    [/\b(cannot|(?:do|does|did|is|are|was|were|has|have|had|would|should|could|will|can) not)\b(?=\s[a-z])/g, (m) => NOT[m] || m.replace(" not", "n't")],
    [/\b(you|we|they|it) will(?=\s[a-z])/gi, "$1'll"], [/(^|[.,;:!?]\s)(it|that|there) is(?=\s[a-z])/gi, "$1$2's"], [/(^|[.,;:!?]\s)(you|we|they) are(?=\s[a-z])/gi, "$1$2're"],
    [/,\s*([.,;:!?])/g, "$1"], [/;$/, "."],
  ];
  const run = (list, t) => list.reduce((s, [a, b]) => s.replace(a, b), t);
  const speak = (t) => run(CHAT, run(SAY, t.replace(/\(([^()]{2,90})\)/g, (m) => m))).trim().replace(/^[,;:.]\s*/, "");

  /* What a teacher says around the text. Lists of phrases are used in turn, so it doesn't repeat itself. */
  const turn = (list) => { let k = 0; return () => list[k++ % list.length]; };
  const teacher = () => ({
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
  const LABELS = [
    [/^(production )?war story:\s*/i, "Let me tell you a story. "], [/^interview tip:\s*/i, "Here's a tip for your interview. "], [/^watch out[!:.]\s*/i, "Be careful here. "],
    [/^mini-challenge:\s*/i, "Here's a small challenge for you. "], [/^rule of thumb:\s*/i, "Here's a simple rule to remember. "], [/^key idea:\s*/i, "The main idea is this. "],
    [/^in plain english:\s*/i, "In simple words, "], [/^deep dive:\s*/i, "If you want to go deeper: "], [/^quick answer:\s*/i, "The quick answer is this. "], [/^scenario[.:]\s*/i, "Picture this. "],
    [/^the idea[.:]\s*/i, "Here's the idea. "], [/^try this yourself:\s*/i, "Here's something you can try yourself. "], [/^aha!\s*/i, "And here's the nice part. "],
    [/^note\.?$/i, "One small note here."], [/^tip\.?$/i, "Here's a tip."], [/^important\.?$/i, "Now, this part is important."], [/^(caution|warning)\.?$/i, "Be careful with this one."],
    [/^after reading this page, you'll be able to:$/i, "By the end of this chapter, you can do all of these things."],
  ];
  const DOING = /^(choose|build|use|pick|write|add|make|test|start|avoid|check|keep|design|set|turn|send|run|measure|put|create|deploy|read|know|find|fix|stop|don't|do|say|ask|show|let|give|name|plan|move|split|trust|never|always)\b/i;
  const heading = (t, big, T) => {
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

  /* ---------- 2. The page → a list of things to say ----------
     Each item: { say, gap: silence after it (seconds), el, s, e: where it sits in el's text (none = all of el) } */
  const NOT_TEXT = "button, svg, .sec-ask, .mermaid, .fig-bar, script, style, .pick-msg, .mode-bar, .skipped, .spoil[hidden], details.ending:not([open]), .story-mode .prose > .long-only, .prose > .st-off";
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
  // Heading → its explanation. learning.js loads the texts and leaves them on .prose as { key: text }.
  // "pre:key" is the spoken intro: what you are going to learn. It is only heard, never shown
  const explains = (pane, pre = "") => {
    const map = new Map(), prose = pane.querySelector(".prose"), seen = {};
    if (prose && prose.why) prose.querySelectorAll("h2, h3").forEach((h) => {
      const n = seen[h.id] = (seen[h.id] || 0) + 1, t = prose.why[pre + h.id.replace(/^h-/, "") + (n > 1 ? "~" + n : "")];
      if (t) map.set(h, t);
    });
    return map;
  };
  // Diagrams, tables and lists have their own texts (explain/<page>.blocks.json, on .prose as .talk):
  // b = said before it, s = { n: said after row or point n }, a = said after it. Counted as in blocks.py
  const letters = (t) => t.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 14);
  const talks = (pane) => {
    const map = new Map(), prose = pane.querySelector(".prose"), seen = {}; let key = "top", n = {};
    if (prose && prose.talk) prose.querySelectorAll("h2, h3, .figure, table, ul, ol").forEach((el) => {
      if (/^H/.test(el.tagName)) { const k = el.id.replace(/^h-/, ""); seen[k] = (seen[k] || 0) + 1; key = k + (seen[k] > 1 ? "~" + seen[k] : ""); n = {}; return; }
      if (el.parentElement.closest("li, table, .toc") || (el.matches(".figure") && !el.querySelector(".mermaid"))) return;
      const type = el.tagName === "TABLE" ? "tab" : el.tagName === "DIV" ? "fig" : "list";
      n[type] = (n[type] || 0) + 1;
      const t = prose.talk[`${type}:${key}:${n[type]}`], one = type === "list" ? el.querySelector("li") : type === "tab" ? el.querySelector("tbody td") : null;
      // The page was changed after the text was written: better no explanation than a wrong one
      if (t && (!one || letters(one.textContent) === t.t)) map.set(el, { ...t, type });
    });
    return map;
  };
  // A teacher waits after a question, so that you can think
  const talk = (el, text, { gap = 0.5, think = 1.3, ...more } = {}) => {
    const list = [];
    text.split("\n").forEach((p) => p.split(/(?<=\?)\s+/).flatMap((q) => cut(q).map(([s, e]) => q.slice(s, e))).forEach((raw, k, all) => {
      const say = tidy(speak(raw)), end = k === all.length - 1;
      if (say) list.push({ el, say, raw, gap: /\?\s*$/.test(raw) ? think : end ? 0.5 : 0.18, ex: true, top: !k, ...more });
    }));
    if (list.length) list[list.length - 1].gap = Math.max(gap, list[list.length - 1].gap);
    return list;
  };
  // area: what is explained, the whole topic or one block; it gets a tinted background. move: go to its start
  const TOPIC = { area: "topic", move: true };
  const explanation = (el, text, first, more = TOPIC) => [{ el, say: first, gap: 0.3, ex: true, top: true, brk: true, ...more }, ...talk(el, text, { gap: 0.9, ...more })];
  // The whole chapter once more, in short ("recap:page", made by the chapter-recap skill). Only heard: the page shows just a button for it
  const RECAPS = ["Before you go, let's look back at the whole chapter. It takes about two minutes.", "Now, a quick recap. Sit back and listen, and I'll go through the whole chapter once more.", "Let's put it all together. Here's the whole chapter again, in short.", "One last thing. Let me tell you the whole chapter again, in a few words."];
  const recap = (p) => {
    const el = p.querySelector(".recap-box"), text = el && p.querySelector(".prose").why["recap:page"]; if (!text) return [];
    const list = [{ el, say: RECAPS[text.length % RECAPS.length], gap: 0.6, ex: true, top: true, brk: true }, ...talk(el, text, { gap: 1, think: 2.8 })];
    return list.map((x) => ({ ...x, part: "Quick recap", tone: cue(x.say) || "w", force: 0.5 }));
  };
  const intro = (el, text) => talk(el, text, { gap: 0.8, pre: true, area: "topic" });
  /* Tone: how a sentence is said. A teacher slows down for the main point, lowers the voice for a danger and lifts it for a
     question. The topic's own tone comes from the page's texts ("tone:<topic>", made by the voice-tone skill) and is used at
     half strength; a sentence that shows its tone itself comes first.
     mix: which voice's melody is mixed in, for women's and men's voices; the voice itself stays the same person */
  const TONES = {
    w: { name: "warm", f: ["af_heart", 0.4], m: ["bm_fable", 0.35], pace: 0.98, rate: 0.98, pitch: 1.04 },
    l: { name: "lively", f: ["af_sarah", 0.5], m: ["am_fenrir", 0.5], pace: 1.03, rate: 1.04, pitch: 1.1 },
    q: { name: "curious", f: ["af_sarah", 0.4], m: ["am_puck", 0.45], pace: 0.98, rate: 0.98, pitch: 1.1, gap: 0.25 },
    t: { name: "tense", f: ["af_kore", 0.5], m: ["am_fenrir", 0.55], pace: 1.05, rate: 1.06, pitch: 0.97 },
    c: { name: "calm", f: ["af_nicole", 0.25], m: ["am_onyx", 0.3], pace: 0.97, rate: 0.94, pitch: 0.98 },
    s: { name: "serious", f: ["af_nicole", 0.4], m: ["am_onyx", 0.5], pace: 1, rate: 0.92, pitch: 0.9, wait: 0.25 },
    k: { name: "main point", f: ["af_nicole", 0.3], m: ["am_onyx", 0.35], pace: 0.93, rate: 0.9, pitch: 0.95, wait: 0.35, gap: 0.3 },
  };
  const CUES = [
    ["q", /\?["”')]*$/],
    ["k", /^(so,? |and |but |now,? )?(please )?(remember|keep this|the (main|key|most important|important|big) (point|idea|thing|lesson|message)|in (one|a single) sentence|in short|the lesson|that's the (cause|root|lesson|whole idea|main)|here's the (point|key))\b/i],
    ["s", /^(but |so,? |and )?(be careful|careful|be warned|watch out|warning|caution|danger|the (danger|risk|trap)|never |don't ever|a common mistake|this is dangerous)|\b(very dangerous|must never)\b/i],
    ["l", /^(so,? |now,? |and )?(imagine|picture (a|an|the|this|your)|think of|for (example|instance)|let's (say|imagine|play)|suppose|here's (an|a|another) (example|story|picture))\b|!["”')]*$/i],
    ["w", /^(hello|welcome|well done|great|good (work|job)|don't worry|that's (normal|fine|okay)|take a short break|you can do)\b|\bwell done\b/i],
  ];
  const cue = (say) => (CUES.find(([, r]) => r.test(say)) || [])[0];
  const setTones = (pane, items) => {
    const moods = new Map(), prose = pane.querySelector(".prose"), seen = {}, why = (prose && prose.why) || {}; let up = "n";
    if (prose) prose.querySelectorAll("h2, h3").forEach((h) => {
      const n = seen[h.id] = (seen[h.id] || 0) + 1, own = why["tone:" + h.id.replace(/^h-/, "") + (n > 1 ? "~" + n : "")];
      if (h.tagName === "H2") up = own || "n";
      moods.set(h, own || up);
    });
    let mood = "n", n = 0;
    items.forEach((it) => {
      const m = moods.get(it.el);
      if (m && !it.ex) { mood = m; n = 0; }
      if (mood === "q" && !it.ex && n++ > 1) mood = "n";              // curious for the question, not for the whole answer
      const c = cue(it.say), base = it.ex ? (m === "q" ? "n" : m || mood) : mood;
      it.tone = c || (base !== "n" ? base : ""); it.force = c ? 1 : 0.5;
      const t = c && TONES[c];
      if (t && t.wait && it.top) it.wait = (it.wait || 0) + t.wait;
      if (t && t.gap && it.gap < 1) it.gap += t.gap;
    });
  };
  // Who speaks? In a story, words in quotation marks get the voice of the person who says them.
  // cast: name → "w3" or "m1", a woman's or a man's voice and its number (explain/cast.json, made by the voice-tone skill)
  let cast = {};
  const SAYS = "(?:says|asks|said|asked|whispers|writes|answers|shouts|adds|laughs|calls|reads|replies|explains|repeats|murmurs|sighs|wrote|answered|begins|admits|agrees|suggests|offers|thinks)";
  const AFTER = new RegExp(`^\\s*(?:${SAYS}\\s+(?:(?:the|an?|his|her|Dr)\\s+)?(\\p{L}+)|(?:the\\s+)?(\\p{L}+)\\s+${SAYS}\\b)`, "u"), BEFORE = new RegExp(`(\\p{L}+)\\s+${SAYS}(?:\\s+[\\p{L}]+){0,4}[,:]?\\s*$`, "u");
  const lastOf = {};
  const speech = (text) => {
    const out = []; let who = null, m, told = 0;
    if (cfg.people === false) return out;
    // "He says" means the man that the story named last: "John closes his eyes. '…,' he says."
    const names = (s) => { for (const x of s.matchAll(/(?:^|[.!?"”]\s+)(?:The\s+)?(\p{L}+)/gu)) { const n = x[1].toLowerCase(); if (cast[n]) lastOf[cast[n][0]] = n; } };
    if (!text.includes('"')) { names(text); return out; }
    const re = /"[^"]{4,}"/g;
    const known = (n) => { if (!n) return null; n = n.toLowerCase(); if (n === "he" || n === "she") return lastOf[n === "he" ? "m" : "w"] || null; return cast[n] ? n : null; };
    while ((m = re.exec(text))) {
      names(text.slice(told, m.index)); told = m.index + m[0].length;
      if (!/[.,!?…:]"$/.test(m[0])) continue;                          // only a word in quotation marks, not speech
      const end = m.index + m[0].length, a = text.slice(end, end + 70).match(AFTER), b = text.slice(Math.max(0, m.index - 70), m.index).match(BEFORE);
      who = known(a && (a[1] || a[2])) || known(b && b[1]) || who;
      if (!who) continue;
      lastOf[cast[who][0]] = who; out.push([m.index, end, who]);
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
  const build = (pane) => {
    const items = [], T = teacher(); let section = "", nList = 0, nChat = 0; lastOf.w = lastOf.m = null;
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
      });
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
    const why = explains(pane), pre = explains(pane, "pre:"); let due = null;
    const flush = (h) => {
      if (!due || (h && !why.has(h) && +h.tagName[1] > +due.tagName[1])) return;
      items.push(...explanation(due, why.get(due), T.explain())); due = null;
    };
    // The same for a diagram, a table or a list: a few words before it, a stop on the way, an example after it
    const blk = talks(pane), LAB = { fig: "the diagram", tab: "the table", list: "the list" };
    const before = (el, b) => { if (b) items.push(...talk(el, b.b, { gap: 0.6, see: true, area: "block", lab: LAB[b.type], fig: b.type === "fig" })); };
    const during = (el, b, n) => {
      if (!b || !b.s || !b.s[n]) return;
      items.push(...talk(el, b.s[n], { gap: 0.6, think: 2.2, area: "block", lab: LAB[b.type] })); const on = T.on();
      if (on) items.push({ el, say: on, gap: 0.4, ex: true, area: "block", lab: LAB[b.type] });
    };
    const after = (el, b) => { if (b) items.push(...talk(el, b.a, { gap: 0.8, think: 1.6, see: b.type === "fig", area: "block", move: b.type !== "fig", lab: LAB[b.type], fig: b.type === "fig" })); };
    // A guess or a decision: wait until the listener has chosen
    const yours = (el) => { if (el.matches(".pick:not(.done)")) items.push({ el, say: el.dataset.kind === "guess" ? "What's your guess? Choose one now." : "What would you do? Choose one now, before we go on.", gap: 5, solo: true }); };
    const BLOCK = "p, ul, ol, pre, table, blockquote, details, figure, div, h1, h2, h3, h4, h5, h6";
    const walk = (el) => {
      if (el.matches(NOT_TEXT) || el.hidden) return;
      const t = el.tagName;
      if (/^H[1-6]$/.test(t)) { flush(el); lastOf.w = lastOf.m = null; }
      if (why.has(el)) due = el;
      if (/^H[1-6]$/.test(t)) {
        add(el, 0.65, { brk: true, as: (x) => heading(x, t === "H2", T) });
        if (pre.has(el)) items.push(...intro(el, pre.get(el)));
        return;
      }
      if (t === "P") return el.querySelector("figure") ? [...el.children].forEach(walk) : add(el, 0.45);
      if (t === "PRE") {
        const c = chat(el, nChat); if (c) { nChat++; return void items.push(...c); }
      }
      if (t === "PRE") return void items.push({ el, say: T.code(), gap: 1.2, solo: true });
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
          if (say.length <= MAX) return void (line.length && items.push({ el: tr, say, gap: 0.5, top: true }));
          cells.forEach((c, i) => add(c, i === cells.length - 1 ? 0.5 : 0.15, { before: label(i) }));
        }
      }
      if (el.children.length && [...el.children].some((c) => c.matches(BLOCK + ", li, summary"))) return [...el.children].forEach(walk);
      if (el.textContent.trim()) add(el, 0.4);
    };
    const h1 = pane.querySelector(".note-head h1"), ld = pane.querySelector(".note-head .lead");
    const st = window.LabStudy && LabStudy.voice(pane);      // short parts: only the open part is read, then its question
    if (st && st.k) items.push({ el: st.bar, say: st.k === st.n - 1 ? `Here comes the last part, part ${st.k + 1}.` : `Part ${st.k + 1} of ${st.n}.`, gap: 0.5, top: true });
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
    if (st) { if (!st.k) items.push({ el: ld || h1, say: `We take this chapter in ${st.n} short parts. After each part I ask you one question, and you answer it aloud. So stay with me.`, gap: 0.8, ex: true, top: true }); }
    else if (teach && parts.length > 2 && items.length) items.push({ el: ld || h1, say: `There are ${parts.length} parts today, so we'll go slowly, one part at a time. If you want to think about something, just pause me.`, gap: 0.8, ex: true, top: true });
    let skip = false;
    [...pane.querySelector(".prose").children].forEach((e) => {
      if (e.tagName === "H2") { section = e.textContent.trim().toLowerCase(); skip = /^(sources|references)$/.test(section); if (skip) flush(); }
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
    if (end) items.push({ el: end, say: "And that's the end of this chapter. Well done! If it's clear to you, mark it as done, and I'll see you in the next one.", gap: 0.3, brk: true });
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
  const unlight = () => { if (window.CSS && CSS.highlights) CSS.highlights.delete("reading"); if (lit) lit.classList.remove("reading-now", "explaining"); lit = null; detail.querySelectorAll(".pointed").forEach((x) => x.classList.remove("pointed")); };
  // Point at the parts of a diagram that the sentence names, like a teacher at the board
  const words = (t) => t.toLowerCase().match(/[a-z0-9]{3,}/g) || [];
  const point = (el, raw) => {
    const said = words(raw), has = (w) => said.some((x) => x === w || (w.length > 4 && x.slice(0, 5) === w.slice(0, 5)));
    el.querySelectorAll("svg .node, svg text.actor, svg .entityBox, svg .messageText, svg .edgeLabel, svg .mindmap-node, svg .taskText, svg .taskTextOutsideRight, svg .data-point").forEach((n) => {
      const own = n.querySelector(".nodeLabel") || n.querySelector(".label") || n, w = words((own.innerText || own.textContent).split("\n").filter((x) => x.trim())[0] || "").slice(0, 4);
      if (w.length && w.every(has)) n.classList.add("pointed");
    });
    const box = el.querySelector(".mermaid.wide"), first = box && box.querySelector(".pointed");   // a wide drawing: bring that part into view
    if (first) { const r = first.getBoundingClientRect(), b = box.getBoundingClientRect(); if (r.left < b.left || r.right > b.right) box.scrollBy({ left: r.left + r.width / 2 - b.left - b.width / 2, behavior: "smooth" }); }
  };
  // While something is explained, its whole background has a soft colour: a topic from its heading to the next topic
  const tint = document.createElement("div"); tint.className = "why-area"; tint.setAttribute("aria-hidden", "true");
  let area = null, moved = null;                    // moved: the explanation that the page has gone to already
  const areaRect = (it) => {
    const r = document.createRange(), prose = it.el.closest(".prose"); r.selectNode(it.el);
    if (it.area === "topic" && prose) {
      const why = explains(pane), hs = [...prose.querySelectorAll("h2, h3")], n = +it.el.tagName[1];
      const to = hs.slice(hs.indexOf(it.el) + 1).find((h) => +h.tagName[1] <= n || why.has(h)) || prose.querySelector(":scope > .done-box");
      if (to) r.setEndBefore(to); else r.setEndAfter(prose.lastElementChild);
    }
    return r.getBoundingClientRect();
  };
  const fit = (it) => {
    const p = tint.parentElement, a = areaRect(it), b = p.getBoundingClientRect(), w = it.el.closest(".prose").getBoundingClientRect();
    tint.style.cssText = `top:${a.top - b.top - 12}px;height:${a.height + 24}px;left:${w.left - b.left - 14}px;width:${w.width + 28}px`;
  };
  const sizes = window.ResizeObserver && new ResizeObserver(() => { if (area && area.el.isConnected) fit(area); });       // a picture has arrived, or something was opened
  const shade = (it) => {
    const same = it && area && it.el === area.el && it.area === area.area;
    area = it; tint.classList.toggle("on", !!it);
    if (!it || same) return;
    const p = it.el.closest(".pane"); if (tint.parentElement !== p) p.append(tint);
    fit(it);
    if (sizes) { sizes.disconnect(); sizes.observe(it.el.closest(".prose")); }
  };
  const calm = () => (matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
  const light = (it) => {
    unlight();
    if (it.step != null) return movie.show(it.step);
    if (it.demo) return shade(null);
    for (let d = it.el.closest("details"); d; d = d.parentElement.closest("details")) if (it.el.tagName !== "SUMMARY" || d !== it.el.parentElement) d.open = true;
    const r = rangeOf(it);
    if (!it.ex && (it.s != null || it.el.tagName === "TR") && window.CSS && CSS.highlights) CSS.highlights.set("reading", new Highlight(r));
    else { lit = it.el; if (!it.area) lit.classList.add("reading-now"); }
    if (it.ex) lit.classList.add("explaining");
    if (it.fig) point(it.el, it.raw || "");
    shade(it.area ? it : null);
    if (!it.move) moved = null;
    if ((it.ex && !it.see && !it.move) || Date.now() < hold) return;
    const b = r.getBoundingClientRect(), box = detail.getBoundingClientRect();
    if (it.move) {
      // The explanation of a whole topic, table or list: show it from its start, once. After that you can look around in it
      if (moved === it.el) return;
      const a = areaRect(it), top = box.top + (pane.classList.contains("has-sbar") ? 104 : 34); moved = it.el;
      if (a.top < top - 20 || a.bottom > box.bottom - 10) {
        detail.scrollBy({ top: a.top - top, behavior: calm() });
        // Pictures that are drawn on the way push the page down: look once more
        setTimeout(() => { if (area && moved === it.el && Date.now() >= hold) { const y = areaRect(it).top - top; if (Math.abs(y) > 30) detail.scrollBy({ top: y, behavior: calm() }); } }, 1100);
      }
      return;
    }
    // The lowest line that is comfortable to read, and not hidden behind the player
    const pl = player.getBoundingClientRect(), mid = box.top + box.height * 0.45;
    const low = Math.min(box.top + box.height * 0.68, pl.top > mid && pl.left < b.right ? pl.top - 12 : Infinity);
    if (b.top < box.top + 90 || b.bottom > low)
      detail.scrollBy({ top: b.top - box.top - box.height * 0.28, behavior: calm() });
  };

  /* ---------- 4. Voices ---------- */
  const NATURAL = [["af_heart", "Heart · woman, US (best)"], ["af_bella", "Bella · woman, US"], ["bf_emma", "Emma · woman, UK"], ["am_michael", "Michael · man, US"], ["am_fenrir", "Fenrir · man, US"], ["bm_george", "George · man, UK"]];
  const synth = window.speechSynthesis;
  const FUN = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|ralph|kathy|eddy|flo\b|grandma|grandpa|reed|rocko|sandy|shelley/i;
  const rank = (v) => (/natural|premium|siri/i.test(v.name) ? 0 : /enhanced|neural/i.test(v.name) ? 1 : /^google/i.test(v.name) ? 2 : /samantha|daniel|karen|rishi|aman|moira|ava|zoe/i.test(v.name) ? 3 : 4);
  // Only for phones and browsers that can't run the natural voices: they speak with their own voice, there is nothing to choose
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
  const made = new Map();                          // group number -> { url, t: when each of its sentences starts }
  const forget = () => { made.forEach((m) => URL.revokeObjectURL(m.url)); made.clear(); gen++; busy = false; };
  // Sentences are spoken in groups of about a paragraph, so the voice flows from one to the next
  // instead of starting again each time. The model sounds best at this length
  let groups = [];
  const size = (t) => t.length + 4 * (t.match(/\d/g) || []).length;       // a number takes longer to say than to write
  // Which voice says it: you choose one for the page and one for the explanations; people in stories get their own
  const WOMEN = ["af_heart", "af_sarah", "bf_emma", "af_kore", "af_aoede", "bf_isabella", "af_bella"], MEN = ["am_michael", "am_fenrir", "bm_george", "am_puck", "bm_fable"];
  const teachN = () => (cfg.teach === "same" ? cfg.voice : cfg.teach || (cfg.voice === "bf_emma" ? "af_heart" : "bf_emma"));
  const HE = /\b(daniel|rishi|aman|alex|arthur|fred|oliver|tom|male|guy|ryan|david|mark|george|james)\b/i;
  const mainD = () => deviceVoices()[0];
  const teachD = () => { const all = deviceVoices(), m = mainD(); return m && all.find((x) => x !== m && HE.test(x.name) !== HE.test(m.name)) || m; };
  const unasked = () => canNatural && mode !== "natural";        // the download of the voices needs a yes first
  const personOf = (who) => { const c = cast[who] || (who.length % 2 ? "w" : "m") + who.charCodeAt(0) % 5; return [c[0], +c.slice(1) || 0]; };
  // Two people on one page or in one film never share a voice. Everybody keeps the own voice if it's free, whoever
  // speaks most comes first; the others take the next free one. key(k, n, j): the voice of try j, "" if there is none
  const SPARE = { w: ["af_nova", "af_alloy", "af_sky"], m: ["bm_lewis", "am_onyx", "am_echo", "am_eric"] };
  const seats = (key, taken = []) => {
    const said = {}, used = new Set(taken), at = {};
    items.forEach((it) => { if (it.who) said[it.who] = (said[it.who] || 0) + 1; });
    const all = Object.keys(said).sort((a, b) => said[b] - said[a]);
    const sit = (who, j) => { const v = key(...personOf(who), j); if (!v || used.has(v)) return false; used.add(v); at[who] = j; return true; };
    all.filter((who) => !sit(who, 0)).forEach((who) => { let j = 1; while (j < 40 && !sit(who, j)) j++; });
    return at;                                                    // nobody here: more people than voices, so the own voice
  };
  const natural = (k, n, j) => { const pool = (k === "w" ? WOMEN : MEN).filter((v) => v !== cfg.voice && v !== teachN()); return j ? [...pool, ...SPARE[k]][j - 1] : pool[n % pool.length]; };
  // "Livelier": the plain and the calm sentences get more life, and everything is a little faster. Films keep their own way
  const lively = () => cfg.live !== false && !movie, awake = (it) => lively() && !it.who && !it.demo && (!it.tone || /[cw]/.test(it.tone)) && TONES.l;
  const dress = () => { const at = seats(natural, items.map((it) => !it.who && it.voice).filter(Boolean)); items.forEach((it) => {
    const up = awake(it), t = up || (cfg.tone !== false && TONES[it.tone]), f = up ? 0.7 : it.force, who = cfg.people !== false && it.who;
    if (who) it.nv = natural(...personOf(who), at[who] || 0);
    else it.nv = it.voice || (it.ex ? teachN() : cfg.voice);
    const mix = t && (/^.m/.test(it.nv) ? t.m : t.f);
    it.mix = mix && mix[0] !== it.nv ? [mix[0], mix[1] * f] : null; it.pace = (t ? 1 + (t.pace - 1) * f : 1) * (it.film ? 0.96 : lively() ? 1.05 : 1);
    it.vk = `${it.nv}|${it.mix || ""}|${it.pace}`;
  }); };
  // The same for the voices of this device: they can change their pitch and pace
  const deviceFor = (it) => {
    const all = deviceVoices(), t = cfg.tone !== false && TONES[it.tone], f = it.force || 0; let v = it.ex ? teachD() : mainD(), pitch = it.pitch || 1;
    if (it.like) v = all.find((x) => it.like.test(x.name)) || v;
    else if (cfg.people !== false && it.who) {
      const PITCH = [1, 1.14, 0.88, 1.06, 0.94], pools = {};
      const from = (k) => { if (!pools[k]) { const pool = all.filter((x) => HE.test(x.name) === (k === "m")), rest = pool.filter((x) => x !== mainD()); pools[k] = rest.length ? rest : pool.length ? pool : all; } return pools[k]; };
      const pick = (k, n, j) => { const L = from(k).length, more = j - 5 * L; return more < 0 ? [from(k)[(n + j) % L], PITCH[(n + j + Math.floor(j / 5)) % 5]] : [from(k)[n % L], [1.22, 0.8, 1.3, 0.74][more % 4]]; };      // many people, few voices: a wider range
      const at = seats((k, n, j) => { const [x, p] = pick(k, n, j); return x ? x.voiceURI + p : ""; });
      [v, pitch] = pick(...personOf(it.who), at[it.who] || 0);
    }
    return { v, pitch: pitch * (t ? 1 + (t.pitch - 1) * f : 1), rate: (t ? 1 + (t.rate - 1) * f : 1) * (lively() ? 1.05 : 1) };
  };
  const regroup = () => {
    dress();
    groups = [];
    items.forEach((it, k) => {
      const g = groups[groups.length - 1], p = items[k - 1], n = size(it.say) + 1;
      // A long sentence that was cut in parts stays together when it can
      const most = p && !it.top && !/[.!?:]["”')]*$/.test(p.say) ? 400 : 270;
      if (!g || it.brk || it.wait || it.vk !== p.vk || it.solo || p.solo || g.len + n > most || (it.top && g.len > 140)) groups.push({ a: k, b: k, len: n });
      else { g.b = k; g.len += n; }
      it.g = groups.length - 1;
    });
    clock();
  };
  // How long it takes. Nobody can know before it is spoken, so it's worked out from the length of the text and the
  // voice's own pace (characters a second), which is measured while it speaks. All times here are for speed 1
  let at = [0], parts = [], spokenAt = 0, heardC = 0, heardT = 0, pace = 14;
  const clock = () => {
    const c = cfg.pace && cfg.pace[mode]; pace = c > 6 && c < 30 ? c : 14;
    at = [0]; items.forEach((it, k) => at.push(at[k] + size(it.say) / pace + (it.gap || 0) + (it.wait || 0)));
    parts = [];
    items.forEach((it, k) => { const h = it.part || it.el.closest("h2"); if (h && (!parts.length || parts[parts.length - 1].h !== h)) parts.push({ k, h, name: (it.part || h.textContent).trim().replace(/^\d+ · /, "") }); });
  };
  const learn = (chars, secs) => {
    heardC += chars; heardT += secs;
    if (heardT < 20) return;
    const was = pace, now = heardC / heardT; heardC /= 2; heardT /= 2;
    cfg.pace = { ...cfg.pace, [mode]: +(cfg.pace && cfg.pace[mode] ? (was + now) / 2 : now).toFixed(2) }; save();
    if (Math.abs(cfg.pace[mode] / was - 1) > 0.03) { clock(); marks(); }
  };
  const pos = () => {
    if (!items.length || state === "stop") return 0;
    const m = mode === "natural" && here(), x = early ? 0 : m ? (audio.src === m.url ? audio.currentTime - (m.t[i - groups[items[i].g].a] || 0) : 0) : state === "play" && spokenAt ? (performance.now() - spokenAt) / 1000 * cfg.speed : 0;
    return at[i] + Math.max(0, Math.min(at[i + 1] - at[i], x));
  };
  const itemAt = (s) => { let a = 0, b = items.length - 1; while (a < b) { const m = (a + b + 1) >> 1; if (at[m] <= s + 0.01) a = m; else b = m - 1; } return a; };
  const partAt = (k) => { let n = -1; parts.forEach((q, j) => { if (q.k <= k) n = j; }); return n; };
  const here = () => (items[i] ? made.get(items[i].g) : null);

  // Where does each sentence end inside a group? Pick the pauses that are long and close to where the text says they should be
  const splits = (pcm, rate, says) => {
    const step = rate / 100 | 0, runs = [];
    for (let f = 0, st = -1, n = pcm.length / step | 0; f <= n; f++) {
      let e = 1; if (f < n) { e = 0; for (let k = f * step; k < (f + 1) * step; k++) e += pcm[k] * pcm[k]; e = Math.sqrt(e / step); }
      if (e < 0.006) { if (st < 0) st = f; } else { if (st > 0 && f - st >= 6) runs.push([st * step, f * step]); st = -1; }
    }
    const w = says.map((x) => x.length + 8 + 3 * (x.match(/\d/g) || []).length), all = w.reduce((a, b) => a + b, 0), N = says.length - 1;
    const want = []; w.reduce((a, b, k) => { if (k < N) want.push(((a + b) / all) * pcm.length); return a + b; }, 0);
    if (runs.length < N) return want.map((x) => [x | 0, x | 0]);
    const cost = (k, r) => (0.4 * Math.abs((r[0] + r[1]) / 2 - want[k]) - (r[1] - r[0])) / rate;
    let best = runs.map((r) => ({ c: N ? cost(0, r) : 0, path: [r] }));
    for (let k = 1; k < N; k++) {
      let m = null; const nx = [];
      runs.forEach((r, j) => { if (j && best[j - 1] && (!m || best[j - 1].c < m.c)) m = best[j - 1]; nx[j] = m ? { c: m.c + cost(k, r), path: [...m.path, r] } : null; });
      best = nx;
    }
    return best.filter(Boolean).reduce((a, b) => (b.c < a.c ? b : a)).path;
  };

  // Sound of a film: every voice equally loud, less sharp "s" sounds, no rumble, and a soft start and end
  const soften = (x, rate) => {
    const y = new Float32Array(x.length), a = 1 - Math.exp(-2 * Math.PI * 2600 / rate), b = 1 - Math.exp(-2 * Math.PI * 70 / rate);
    let lo = 0, deep = 0, sum = 0, n = 0;
    for (let k = 0; k < x.length; k++) { lo += a * (x[k] - lo); deep += b * (x[k] - deep); y[k] = lo + 0.5 * (x[k] - lo) - deep; if (Math.abs(y[k]) > 0.012) { sum += y[k] * y[k]; n++; } }
    const up = n ? Math.max(0.5, Math.min(2.2, 0.095 / Math.sqrt(sum / n))) : 1, start = rate * 0.02, end = rate * 0.09;
    for (let k = 0; k < y.length; k++) { const v = y[k] * up, m = Math.abs(v); y[k] = (m > 0.6 ? Math.sign(v) * (0.6 + 0.35 * Math.tanh((m - 0.6) / 0.35)) : v) * Math.min(1, k / start, (y.length - k) / end); }
    return y;
  };
  const wav = (pcm, rate, its) => {
    // Trim the model's own silence, then add the pause a person would make. A fifth of a second stays
    // before the first word: speakers and headphones swallow a sound that starts at once
    let a = 0, b = pcm.length;
    while (a < b && Math.abs(pcm[a]) < 0.008) a++;
    while (b > a && Math.abs(pcm[b - 1]) < 0.008) b--;
    a = Math.max(0, a - rate * 0.2 | 0); b = Math.min(pcm.length, b + rate * 0.08 | 0);
    const x = its[0].film ? soften(pcm.subarray(a, b), rate) : pcm.subarray(a, b), cuts = its.length > 1 ? splits(x, rate, its.map((it) => it.say)) : [];
    // Pieces of sound, each followed by some silence
    const parts = [], t = [0]; let from = 0, len = 0;
    cuts.forEach(([p, q], k) => {
      const mid = (p + q) >> 1, more = q > p ? Math.max(0, its[k].gap * rate - (q - p)) | 0 : 0;
      parts.push([from, mid, more]); len += mid - from + more; from = mid;
      t.push(Math.max(0, (len + q - mid) / rate - 0.12));
    });
    const tail = Math.max(0.05, its[its.length - 1].gap - 0.17) * rate | 0;
    parts.push([from, x.length, tail]); len += x.length - from + tail;
    const buf = new ArrayBuffer(44 + len * 2), v = new DataView(buf);
    const str = (o, s) => [...s].forEach((c, k) => v.setUint8(o + k, c.charCodeAt(0)));
    str(0, "RIFF"); v.setUint32(4, 36 + len * 2, true); str(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, len * 2, true);
    let o = 44;
    parts.forEach(([p, q, more]) => { for (let k = p; k < q; k++, o += 2) v.setInt16(o, Math.max(-1, Math.min(1, x[k])) * 32767, true); o += more * 2; });
    if (x.length > rate * 0.5) learn(its.reduce((n, it) => n + size(it.say), 0), len / rate - its.reduce((n, it) => n + it.gap, 0));
    return { url: URL.createObjectURL(new Blob([buf], { type: "audio/wav" })), t };
  };
  // Keep the next few sentences ready, so there is no wait between them
  const pump = () => {
    if (!ready || busy || mode !== "natural") return;
    const g = items[i].g;
    for (const [k, m] of made) if (k < g - 3 || k > g + 10) { URL.revokeObjectURL(m.url); made.delete(k); }
    for (let k = g; k < Math.min(groups.length, g + 7); k++) if (!made.has(k)) {
      busy = true; worker.postMessage({ type: "say", id: k, gen, text: items.slice(groups[k].a, groups[k].b + 1).map((it) => it.say).join(" "), voice: items[groups[k].a].nv, mix: items[groups[k].a].mix, pace: items[groups[k].a].pace }); return;
    }
  };
  const startWorker = () => {
    if (worker) return;
    loading = true; prog = 0;
    worker = new Worker("voice-worker.js" + V, { type: "module" });
    const fail = (msg) => {
      worker.terminate(); worker = null; ready = loading = false; forget();
      pause(); note = `${msg}. Press play to try again.`; draw();
    };
    worker.onerror = () => fail("The natural voice could not start");
    worker.onmessage = ({ data: d }) => {
      if (d.type === "progress") { prog = d.p; draw(); }
      else if (d.type === "ready") { ready = true; loading = false; cfg.got = true; save(); note = ""; pump(); draw(); }
      else if (d.type === "error" && d.stage === "load") fail(d.message);
      else if (d.gen === gen) {
        busy = false;
        // One paragraph that fails is skipped, not the whole page
        const its = items.slice(groups[d.id].a, groups[d.id].b + 1);
        made.set(d.id, d.type === "audio" ? wav(d.audio, d.rate, its) : wav(new Float32Array(1), 24000, its.slice(0, 1)));
        if (d.id === items[i].g && state === "play" && !early) sound();
        pump();
      }
    };
    worker.postMessage({ type: "load", voice: cfg.voice });
  };
  let prog = 0, note = "";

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
  const next = () => {
    if (items[i] && items[i].ask) { pause(); note = "Your turn: choose A, B or C"; draw(); return movie.ask(); }     // a film waits for your answer
    if (i + 1 < items.length) return go(i + 1);
    const m = movie; stop(); note = m ? "The end" : items[i] && items[i].demo ? "Those were the voices" : solo ? (items[i] && items[i].part ? "That was the recap." : "That was the explanation.") : pane && pane.matches(".prac-pane") ? "That is all of it." : "End of the chapter.";
    if (!m && !solo && pane && window.LabStudy && LabStudy.ended(pane)) note = "Your turn: answer aloud, then go to the next part";
    draw(); if (m) m.end(); };
  const sound = (resume) => {
    const m = here();
    if (!m) return draw();
    if (audio.src !== m.url) audio.src = m.url;
    if (!resume) audio.currentTime = m.t[i - groups[items[i].g].a] || 0;
    audio.playbackRate = cfg.speed;
    audio.play().catch((e) => { if (e.name === "NotAllowedError") pause(); });
    draw();
  };
  // Move the highlight along with the voice
  setInterval(() => {
    const m = state === "play" && mode === "natural" && !audio.paused && here();
    if (!m || audio.src !== m.url) return;
    const g = groups[items[i].g]; let k = i;
    while (k < g.b && m.t[k + 1 - g.a] != null && audio.currentTime >= m.t[k + 1 - g.a]) k++;
    if (k !== i) { i = k; light(items[i]); draw(); pump(); }
  }, 80);
  audio.addEventListener("ended", () => {
    const m = here();
    if (state !== "play" || mode !== "natural" || !m || audio.src !== m.url) return;
    i = groups[items[i].g].b; next();
  });
  let utter = null, dud = 0;                       // utter is kept, or Chrome may drop it before it ends
  const go = (k) => {
    if (unasked()) { wanted = true; return draw(); }
    quiet(); spokenAt = 0;
    i = Math.max(0, Math.min(items.length - 1, k)); state = "play";
    const it = items[i], my = token;
    const begin = () => {
      if (my !== token) return;
      early = false;
      if (mode === "natural") { sound(); pump(); return; }
      utter = new SpeechSynthesisUtterance(it.say);
      const { v, pitch, rate } = deviceFor(it);
      utter.pitch = pitch;
      if (v) { utter.voice = v; utter.lang = v.lang; }
      utter.rate = cfg.speed * rate;
      const t0 = spokenAt = performance.now();
      utter.onend = utter.onerror = (e) => {
        if (my !== token) return;
        // "Finished" at once means nothing was spoken: stop, don't race through the page
        const took = (performance.now() - t0) / 1000;
        dud = took < 0.08 ? dud + 1 : 0;
        if (e.type === "end" && took > 1) learn(size(it.say), took * cfg.speed);
        if (dud > 1) { dud = 0; pause(); note = "The sound isn't working in this browser."; return draw(); }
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
  const stop = () => { quiet(); sleep(); state = "stop"; unlight(); shade(null); note = ""; draw(); };
  const onScreen = () => {
    if (detail.scrollTop < 150) return 0;
    const top = detail.getBoundingClientRect().top + 70;
    let k = items.findIndex((it) => { if (it.ex && !it.fig) return false; const b = rangeOf(it).getBoundingClientRect(); return b.height && b.bottom > top + 10; });
    while (k > 0 && items[k - 1].see && !items[k - 1].fig) k--;     // the first row of a table: start with the words before it
    return k < 0 ? 0 : k;
  };
  // The item where a selection starts; a sentence picked in the middle is split there. -1: not a part that is read
  let startAt = null;
  const seek = (sel) => {
    const at = [sel.startContainer, sel.startOffset];
    const k = items.findIndex((it) => { if (it.ex) return false; const r = rangeOf(it); return r.comparePoint(...at) <= 0 && !(r.endContainer === at[0] && r.endOffset === at[1]); });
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
    items[k + 1].brk = true;
    forget(); regroup();
    return k + 1;
  };
  // solo: only one explanation is played, started from the bulb beside a heading
  let solo = false, startEx = null, movie = null, startFilm = null, fresh = false, wanted = false;   // fresh: made when the page opened, not played yet
  const load = (p) => {
    if (movie) { const m = movie; movie = null; m.closed(); }
    quiet(); forget(); shade(null); moved = null; pane = p; solo = fresh = false; state = "stop"; i = 0;
    items = build(p).filter((x) => (cfg.ex !== false ? !x.plain : !x.ex)); regroup();
  };
  // Explanations were switched on or off (or have just arrived): keep the place
  const sync = () => {
    if (!pane || state === "stop") return greet();
    if (solo) return draw();
    const was = state, cur = items.slice(i).find((x) => !x.ex) || items[items.length - 1];
    load(pane);
    if (!cur) return draw();
    i = items.findIndex((x) => !x.ex && x.el === cur.el && (cur.s == null || x.e > cur.s));
    if (i < 0) i = Math.max(0, items.findIndex((x) => x.el === cur.el || cur.el.compareDocumentPosition(x.el) & 4));
    if (was === "play") go(i); else { state = "pause"; draw(); }
  };
  // The player is there from the start, with the length of the chapter; one press starts it
  const held = {
    get: (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set: (k, v) => { try { if (v) localStorage.setItem(k, JSON.stringify(v)); else localStorage.removeItem(k); } catch (e) { /* private mode */ } },
  };
  const partNow = () => (window.LabStudy ? LabStudy.partNow() : null);      // the open part in study mode
  const slugNow = () => location.hash.slice(1).split("/")[0];
  const keepPlace = () => {
    if (movie) return held.set("lab-film", i > 1 && i < items.length - 1 ? { id: movie.id, k: i } : null);
    if (!pane || solo || fresh || !pane.isConnected || !pane.querySelector(".listen-btn")) return;
    if (state !== "stop") { let k = i; while (k > 0 && items[k].say.length < 25) k--; held.set("lab-voice", { s: slugNow(), p: partNow(), say: items[k].say, i: k }); }
    else if ((held.get("lab-voice") || {}).s === slugNow()) held.set("lab-voice", null);
  };
  // Another tab, another app or a locked phone: the voice and the film stop, and the place is kept
  const away = () => { if (state === "play") { pause(); note = "Paused while you were away. Press play to go on"; draw(); } keepPlace(); };
  const greet = () => {
    const p = detail.querySelector(".pane");
    if (state !== "stop" || movie || startFilm || !p || !p.querySelector(".prose > :not(.note-loading)")) return draw();
    load(p); fresh = true;
    // Stopped in the middle last time, also before a reload: the player waits at that sentence
    const h = held.get("lab-voice"), at0 = h && h.s === slugNow() && h.p === partNow() ? items.reduce((a, x, k) => (x.say === h.say && (a < 0 || Math.abs(k - h.i) < Math.abs(a - h.i)) ? k : a), -1) : -1;
    if (at0 > 0) { i = at0; state = "pause"; fresh = false; note = "Press play to go on where you stopped"; }
    if (box.hidden && !cfg.shut && p.querySelector(".listen-btn")) { box.hidden = false; fillVoices(); }
    draw(); if (!box.hidden) place(cfg.x, cfg.y);
  };
  const play = () => {
    const p = detail.querySelector(".pane");
    if (!p || !p.querySelector(".prose > :not(.note-loading)")) return;
    note = "";
    if (startFilm) {
      const m = startFilm; startFilm = null; load(p); solo = true; movie = m;
      items = m.steps.map((s, k) => { const c = m.cast[s.by] || {}, by = (c.name || "").replace(/^Dr /, "").split(/[^A-Za-z]/)[0].toLowerCase(); return { el: p, step: k, say: s.say, gap: s.gap, ask: s.ask, part: s.part, tone: s.tone || (s.by ? cue(s.say) : "w"), force: 0.5, film: true, who: cast[by] ? by : null, voice: c.voice, like: cast[by] ? null : c.like, pitch: c.pitch, brk: true, top: true }; });      // people sound as in the chapters; the storyteller is always warm
      regroup();
    }
    if (movie && !startAt && !startEx) {
      if (mode === "natural" && !worker) startWorker();
      if (state !== "pause") { const k = movie.from || 0; movie.from = 0; return go(k < items.length ? k : 0); }
      if (items[i].ask) return go(i);
    }
    if (startEx) {
      const h = startEx, again = h.matches(".recap-box") ? recap(p) : null, b = talks(p).get(h), text = b ? `${b.b}\n${b.a}` : explains(p).get(h); startEx = null;
      if (again) { load(p); solo = true; items = again; regroup(); }
      else if (text) { load(p); solo = true; items = explanation(h, text, "Let me explain this one.", b ? { see: true, area: "block", fig: b.type === "fig" } : TOPIC); setTones(p, items); regroup(); }
      if (mode === "natural" && !worker) startWorker();
      return text || again ? go(0) : draw();
    }
    if (p !== pane || fresh || (solo && (state === "stop" || startAt))) load(p);
    if (!items.length) return;
    if (mode === "natural" && !worker) startWorker();
    hold = 0; moved = null;
    if (startAt) {
      quiet();
      const k = seek(startAt); startAt = null;
      if (k < 0) { stop(); note = "That part is not read aloud."; return draw(); }
      return go(k);
    }
    if (state === "pause") {
      if (mode === "natural" && here() && audio.src === here().url && !audio.ended) {
        // Go back half a second, so the word you paused on is heard again
        state = "play"; light(items[i]); pump(); draw();
        const my = token; audio.currentTime = Math.max(0, audio.currentTime - 0.5);
        gapT = setTimeout(() => { if (my === token) sound(true); }, wake());
      } else go(i);
    } else go(onScreen());
  };
  // Going somewhere else keeps a paused player paused
  const jump = (k) => { if (!items.length) return; hold = 0; moved = null; note = ""; const was = state; if (mode === "natural" && !worker) startWorker(); go(k); if (was === "pause") pause(); };
  const skip = (secs) => { if (state === "stop") return; const k = itemAt(pos() + secs * cfg.speed); jump(secs > 0 ? Math.max(i + 1, k) : k); };
  const part = (d) => {
    if (state === "stop" || !parts.length) return;
    const n = partAt(i);
    // Like on a music player: "previous" first goes back to the start of this part
    if (d < 0) jump(n < 0 ? 0 : pos() - at[parts[n].k] > 4 * cfg.speed ? parts[n].k : n ? parts[n - 1].k : 0);
    else if (parts[n + 1]) jump(parts[n + 1].k);
  };

  /* ---------- 6. The floating player ---------- */
  const S = (d) => `<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${d}</svg>`;
  const TEN = (tip, right) => `<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${right ? "M19.3 9A8 8 0 1 0 20 12.8" : "M4.7 9A8 8 0 1 1 4 12.8"}"/><path d="${tip}"/><text x="12" y="15.6" text-anchor="middle" font-size="7.6" font-weight="700" fill="currentColor" stroke="none">10</text></svg>`;
  const ICO = { play: S('<path d="M7 4.5v15l13-7.5z"/>'), pause: S('<path d="M6 4.5h4.2v15H6zM13.8 4.5H18v15h-4.2z"/>'), stop: S('<rect x="5.5" y="5.5" width="13" height="13" rx="2"/>'), prev: S('<path d="M6 5h2.4v14H6zM19 5v14L9.5 12z"/>'), nxt: S('<path d="M15.6 5H18v14h-2.4zM5 5l9.5 7L5 19z"/>'), back: TEN("M4.2 4.6v4.6h4.6"), fwd: TEN("M19.8 4.6v4.6h-4.6", true) };
  const box = player;
  box.className = "player"; box.hidden = true; box.setAttribute("aria-label", "Listen to this chapter");
  box.innerHTML = `
    <header title="Drag to move"><i class="pl-grip" aria-hidden="true"></i><span class="pl-msg" role="status"></span><span class="pl-seg" role="group" aria-label="Where the player sits"><button type="button" data-p="float" title="Float: drag it anywhere">Float</button><button type="button" data-p="pin" title="Pin: fixed at the bottom of the page">📌 Pin</button></span><button type="button" data-p="close" aria-label="Close the player" title="Close">✕</button></header>
    <div class="pl-seek"><span class="pl-now" title="Time done">0:00</span><span class="pl-line"><i class="pl-marks" aria-hidden="true"></i><input type="range" min="0" max="1" value="0" step="1" aria-label="Place in this chapter"></span><button type="button" data-p="left" class="pl-left"></button></div>
    <div class="pl-get" hidden><p><b>The voices sound like real people.</b> They are a free, one-time download of 326 MB and stay on this computer.</p>
      <div><button type="button" data-p="get" class="pl-pri">Get the voices</button><button type="button" data-p="later">Not now</button></div></div>
    <div class="pl-main"><div class="pl-btns">
      <button type="button" data-p="prev" aria-label="Previous part" title="Previous part">${ICO.prev}</button>
      <button type="button" data-p="back" aria-label="Back 10 seconds" title="Back 10 seconds">${ICO.back}</button>
      <button type="button" data-p="play" class="pl-pri"></button>
      <button type="button" data-p="fwd" aria-label="Forward 10 seconds" title="Forward 10 seconds">${ICO.fwd}</button>
      <button type="button" data-p="next" aria-label="Next part" title="Next part">${ICO.nxt}</button>
      <button type="button" data-p="stop" aria-label="Stop" title="Stop">${ICO.stop}</button></div>
      <div class="pl-opts"><button type="button" data-p="speed" aria-expanded="false" aria-controls="pl-speed" title="Reading speed">1×</button><select data-s="voice" aria-label="Voice"></select><button type="button" data-p="ex" aria-label="Explain each topic">💡<span> Explain</span></button><button type="button" data-p="cast" aria-expanded="false" aria-controls="pl-cast" title="Voices and tone">🎭<span> Voices</span></button></div></div>`;
  document.body.append(box);
  const panel = document.createElement("div");
  panel.className = "pl-cast"; panel.id = "pl-cast"; panel.hidden = true; panel.setAttribute("role", "group"); panel.setAttribute("aria-label", "Voices and tone");
  panel.innerHTML = `<p><b>Voices and tone</b><button type="button" data-c="close" aria-label="Close">✕</button></p>
    <label>Reads the page <select data-c="read"></select></label>
    <label>Explains it <select data-c="teach"></select></label>
    <label class="on"><input type="checkbox" data-c="people"> People in the stories have their own voices</label>
    <label class="on"><input type="checkbox" data-c="tone"> The tone changes with the topic</label>
    <label class="on"><input type="checkbox" data-c="live"> Livelier and a little faster, to keep you awake</label>
    <button type="button" data-c="try" class="try">▶ Hear the voices and tones</button>`;
  document.body.append(panel);
  const gauge = document.createElement("div");
  gauge.className = "pl-speed"; gauge.id = "pl-speed"; gauge.hidden = true; gauge.setAttribute("role", "group"); gauge.setAttribute("aria-label", "Reading speed");
  gauge.innerHTML = `<b></b><button type="button" data-v="0.05" aria-label="A little faster">+</button><input type="range" min="0.5" max="2" step="0.05" aria-orientation="vertical" aria-label="Reading speed"><button type="button" data-v="-0.05" aria-label="A little slower">−</button><button type="button" data-v="1">Normal</button>`;
  document.body.append(gauge);
  const $ = (s) => box.querySelector(s);
  const range = $(".pl-seek input"), hms = (s) => { s = Math.max(0, Math.round(s)); const h = s / 3600 | 0, m = (s % 3600) / 60 | 0, x = String(s % 60).padStart(2, "0"); return h ? `${h}:${String(m).padStart(2, "0")}:${x}` : `${m}:${x}`; };
  const inWords = (s) => { const m = Math.round(s / 60); return m < 1 ? "less than a minute" : m === 1 ? "1 minute" : `${m} minutes`; };
  const put = (s, x) => { const e = $(s); if (e.textContent !== x) e.textContent = x; };
  const total = () => at[at.length - 1];
  let drag = false, marksOf = null;
  const times = () => {
    const all = total() / cfg.speed, now = (drag ? +range.value : pos()) / cfg.speed, left = $(".pl-left");
    put(".pl-now", hms(now)); put(".pl-left", cfg.total ? hms(all) : "−" + hms(Math.max(0, Math.round(all) - Math.round(now))));
    left.title = cfg.total ? "The whole time. Press to see the time left" : "Time left. Press to see the whole time";
    left.setAttribute("aria-label", cfg.total ? `Whole time ${inWords(all)}` : `${inWords(all - now)} left`);
    if (!drag) { range.max = Math.max(1, Math.round(total())); range.value = Math.round(pos()); }
    range.disabled = !items.length;
    range.style.setProperty("--done", `${total() ? (now * cfg.speed / total()) * 100 : 0}%`);
    range.setAttribute("aria-valuetext", `${inWords(now)} of ${inWords(all)}`);
    if (navigator.mediaSession && navigator.mediaSession.setPositionState && state !== "stop" && all > 0) try { navigator.mediaSession.setPositionState({ duration: all, position: Math.min(all, now), playbackRate: 1 }); } catch (e) { /* not supported */ }
  };
  const marks = () => { $(".pl-marks").innerHTML = parts.map((q) => `<b style="left:${(at[q.k] / total()) * 100}%"></b>`).join(""); times(); };
  const partName = (k) => { const n = partAt(k); return n < 0 ? "" : " · " + parts[n].name; };
  setInterval(() => { if (state === "play" && !box.hidden) times(); }, 500);
  const draw = () => {
    const on = state === "play", waiting = on && mode === "natural" && !here();
    const b = $('[data-p="play"]'), want = on ? "pause" : "play";
    if (b.dataset.i !== want) { b.dataset.i = want; b.innerHTML = ICO[want]; b.title = on ? "Pause" : "Play"; b.setAttribute("aria-label", b.title); }
    const asking = unasked() && wanted;
    const ex = $('[data-p="ex"]'), pr = detail.querySelector(".prose"), some = !!(pr && (pr.why || pr.talk));
    ex.disabled = !some || !!movie; ex.setAttribute("aria-pressed", some && cfg.ex !== false);
    ex.title = some ? "Explain each topic, diagram, table and list, with examples" : "This page has no spoken explanations yet";
    $(".pl-get").hidden = !asking; $(".pl-main").hidden = asking;
    ["stop", "back", "fwd"].forEach((p) => { $(`[data-p="${p}"]`).disabled = state === "stop"; });
    $('[data-p="prev"]').disabled = state === "stop" || !parts.length; $('[data-p="next"]').disabled = state === "stop" || !parts[partAt(i) + 1];
    const msg = note || (loading ? (prog < 1 && !cfg.got ? `Downloading the voice… ${Math.round(prog * 100)}%` : "Getting the voice ready…") : waiting ? "One moment…" : state === "stop" ? (movie ? "Press play to watch" : "Listen to this chapter") : `${!on ? "Paused" : movie ? "🎬 Film" : items[i] && items[i].demo ? "🎭 " + (items[i].tone ? "Tone: " + TONES[items[i].tone].name : items[i].who ? "A person in a story" : "The page") : items[i] && items[i].who ? "🗣 " + items[i].who[0].toUpperCase() + items[i].who.slice(1): items[i] && items[i].pre ? "🎯 What you'll learn" : items[i] && items[i].ex ? "💡 Explaining" + (items[i].lab ? " " + items[i].lab : "") : "Reading"}${drag ? partName(itemAt(+range.value)) : partName(i)}`);
    put(".pl-msg", msg); $(".pl-msg").title = msg;
    if (marksOf !== at) { marksOf = at; marks(); } else times();
    document.querySelectorAll(".listen-btn").forEach((l) => l.classList.toggle("on", on && !movie));
    if (movie) movie.state(on && !waiting ? "play" : state);
    if (navigator.mediaSession) navigator.mediaSession.playbackState = on ? "playing" : state === "pause" ? "paused" : "none";
  };
  const fillVoices = () => {
    const opts = NATURAL.map(([v, l]) => `<option value="${v}">${l}</option>`).join(""), sel = $('[data-s="voice"]');
    const read = panel.querySelector('[data-c="read"]'), teach = panel.querySelector('[data-c="teach"]');
    sel.hidden = read.parentElement.hidden = teach.parentElement.hidden = !canNatural; box.classList.toggle("one-voice", !canNatural);
    sel.innerHTML = read.innerHTML = opts; sel.value = read.value = cfg.voice;
    teach.innerHTML = `<option value="">Chosen for you</option><option value="same">The same voice</option>${opts}`; teach.value = cfg.teach || "";
    panel.querySelector('[data-c="people"]').checked = cfg.people !== false; panel.querySelector('[data-c="tone"]').checked = cfg.tone !== false; panel.querySelector('[data-c="live"]').checked = cfg.live !== false;
  };
  // Pinned: a bar along the bottom that takes its own space. Floating: stay inside the window, wherever it was dragged
  const place = (x, y) => {
    const pin = cfg.pin || !!movie || !!startFilm;
    box.classList.toggle("cinema", !!movie || !!startFilm);
    box.classList.toggle("pinned", pin);
    $('[data-p="pin"]').setAttribute("aria-pressed", !!cfg.pin); $('[data-p="float"]').setAttribute("aria-pressed", !cfg.pin);
    $("header").title = pin ? "" : "Drag to move";
    document.body.style.setProperty("--pl-h", pin && !box.hidden ? box.offsetHeight + "px" : "0px");
    if (pin) { box.style.left = box.style.top = ""; return; }
    const w = box.offsetWidth, h = box.offsetHeight;
    if (x == null) { x = innerWidth - w - 22; y = innerHeight - h - 84; }
    box.style.left = Math.max(8, Math.min(innerWidth - w - 8, x)) + "px";
    box.style.top = Math.max(8, Math.min(innerHeight - h - 8, y)) + "px";
  };
  // A longer message can make the pinned bar taller
  if (window.ResizeObserver) new ResizeObserver(() => { if (cfg.pin || movie) place(cfg.x, cfg.y); }).observe(box);
  const head = $("header");
  head.addEventListener("pointerdown", (e) => {
    if (cfg.pin || movie || e.target.closest("button")) return;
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
  const unlock = () => { if (unlocked) return; unlocked = true; audio.src = wav(new Float32Array(1), 24000, [{ gap: 0.2, say: "" }]).url; audio.play().catch(() => {}); };
  const pick = (v) => {
    const was = state;
    quiet(); forget(); note = ""; heardC = heardT = 0;
    cfg.voice = v; if (mode === "natural") startWorker();
    save(); regroup();
    if (was === "play") go(i); else { if (was === "pause") state = "pause"; draw(); }
  };
  range.addEventListener("input", () => { drag = true; draw(); });
  range.addEventListener("keydown", (e) => { const d = { ArrowLeft: -10, ArrowDown: -10, ArrowRight: 10, ArrowUp: 10 }[e.key]; if (d) { e.preventDefault(); skip(d); } });
  range.addEventListener("change", () => { drag = false; jump(itemAt(+range.value)); });
  const open = async () => {
    await checked;
    wanted = true; if (cfg.shut) { cfg.shut = false; save(); }
    box.hidden = false; fillVoices(); draw(); place(cfg.x, cfg.y);
    if (!unasked()) play();
  };
  const from = (range) => { unlock(); startAt = range; open(); };
  // A film is a list of lines with pictures (film.js); the player speaks them, and tells the film which line it is
  const film = (m) => { unlock(); startAt = startEx = null; startFilm = m; box.classList.add("cinema"); open(); };
  const say = (k, text) => { if (!movie) return; if (text) { items[k].say = text; forget(); regroup(); } note = ""; go(k); };
  const explain = (h) => { unlock(); startAt = null; startEx = h; open(); };
  const close = () => { const f = movie || startFilm; if (movie) keepPlace(); stop(); startAt = startEx = startFilm = null; if (movie) { const m = movie; movie = null; m.closed(); pane = null; items = []; i = 0; solo = false; forget(); clock(); draw(); } box.hidden = true; place(cfg.x, cfg.y); showSpeed(false); if (f) greet(); };
  const showCast = (on) => {
    panel.hidden = !on; $('[data-p="cast"]').setAttribute("aria-expanded", on);
    if (!on) return;
    fillVoices(); const r = box.getBoundingClientRect(), up = r.top > panel.offsetHeight + 16;
    panel.style.right = Math.max(10, innerWidth - r.right + 14) + "px"; panel.style.top = (up ? r.top - panel.offsetHeight - 8 : Math.min(r.bottom + 8, innerHeight - panel.offsetHeight - 8)) + "px";
  };
  // Speed: any point between half and double. You hear it while you drag; a phone's own voice starts its sentence again
  const speedBar = gauge.querySelector("input");
  const setSpeed = (v, done) => {
    cfg.speed = Math.round(Math.max(0.5, Math.min(2, v)) * 100) / 100; const l = cfg.speed + "×";
    speedBar.value = cfg.speed; speedBar.setAttribute("aria-valuetext", l); gauge.querySelector("b").textContent = l;
    const b = $('[data-p="speed"]'); b.textContent = l; b.setAttribute("aria-label", "Reading speed " + l);
    audio.playbackRate = cfg.speed; times();
    if (done) { save(); if (state === "play" && mode === "device") go(i); }
  };
  const showSpeed = (on) => {
    gauge.hidden = !on; const b = $('[data-p="speed"]'); b.setAttribute("aria-expanded", on);
    if (!on) return;
    showCast(false); const r = b.getBoundingClientRect(), h = gauge.offsetHeight, w = gauge.offsetWidth;
    gauge.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
    gauge.style.top = Math.max(8, r.top - h - 8 > 0 ? r.top - h - 8 : Math.min(r.bottom + 8, innerHeight - h - 8)) + "px"; speedBar.focus({ preventScroll: true });
  };
  speedBar.addEventListener("input", () => setSpeed(+speedBar.value));
  speedBar.addEventListener("change", () => setSpeed(+speedBar.value, true));
  gauge.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setSpeed(b.dataset.v === "1" ? 1 : cfg.speed + +b.dataset.v, true); });
  document.addEventListener("pointerdown", (e) => { if (!gauge.hidden && !e.target.closest('.pl-speed, [data-p="speed"]')) showSpeed(false); });
  // Say it again in the new way, from the same sentence
  const again = () => { save(); const was = state; quiet(); forget(); regroup(); if (was === "play") go(i); else { state = was; draw(); } };
  const TRY = [["", "This is the voice that reads the page to you."], ["w", "And I'm the one who explains it. Welcome!", 1], ["l", "Imagine a parcel that crows like a rooster!", 1], ["q", "Now, who would notice if nothing happens?", 1], ["c", "Let's go through this slowly, one step at a time.", 1], ["t", "Monday, twenty past four. The payment is taken, and nobody comes."], ["s", "Be careful. A missing step makes no noise.", 1], ["k", "Remember this: somebody must notice the silence.", 1], ["", "Hello! I'm a person in one of the stories.", 0, "w1"], ["", "And so am I. We all sound a little different.", 0, "m1"]];
  const tryOut = () => {
    const p = detail.querySelector(".pane"); if (!p) return;
    unlock(); if (movie) return; quiet(); load(p); solo = true; panel.hidden = false;
    items = TRY.map(([tone, say, ex, who]) => { if (who) cast["try-" + who] = who; return { el: p, demo: true, say, tone, force: 1, ex: !!ex, who: who && "try-" + who, gap: 0.6, top: true, brk: true }; });
    regroup(); if (mode === "natural" && !worker) startWorker(); note = ""; go(0);
  };
  panel.addEventListener("click", (e) => { const c = (e.target.closest("button") || { dataset: {} }).dataset.c; if (c === "close") showCast(false); else if (c === "try") tryOut(); });
  panel.addEventListener("change", (e) => {
    const c = e.target.dataset.c, v = e.target.value;
    if (c === "read") return pick(v), fillVoices();
    if (c === "teach") cfg.teach = v; else cfg[c] = e.target.checked;
    if (c === "people" && pane && !solo) { save(); return sync(); }
    again();
  });
  document.addEventListener("pointerdown", (e) => { if (!panel.hidden && !e.target.closest(".pl-cast, .player")) showCast(false); });
  document.addEventListener("keydown", (e) => { if (e.key !== "Escape") return; if (!gauge.hidden) { e.stopPropagation(); showSpeed(false); $('[data-p="speed"]').focus(); } else if (!panel.hidden) showCast(false); }, true);
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-p]"); if (!b) return;
    unlock();
    const p = b.dataset.p;
    if (p === "play") state === "play" ? pause() : unasked() ? open() : play();
    else if (p === "stop") stop();
    else if (p === "back") skip(-10);
    else if (p === "fwd") skip(10);
    else if (p === "prev") part(-1);
    else if (p === "next") part(1);
    else if (p === "cast") showCast(panel.hidden);
    else if (p === "left") { cfg.total = !cfg.total; save(); times(); }
    else if (p === "close") { cfg.shut = true; save(); close(); }
    else if (p === "ex") { cfg.ex = cfg.ex === false; save(); sync(); }
    else if (p === "pin" || p === "float") { cfg.pin = p === "pin"; save(); place(cfg.x, cfg.y); }
    else if (p === "speed") showSpeed(gauge.hidden);
    else if (p === "later") { wanted = false; close(); }
    else { mode = cfg.mode = "natural"; save(); fillVoices(); play(); draw(); place(cfg.x, cfg.y); }
  });
  $('[data-s="voice"]').addEventListener("change", (e) => pick(e.target.value));
  document.addEventListener("click", (e) => {
    if (!e.target.closest(".listen-btn")) return;
    unlock();
    if (!box.hidden && state === "play") pause(); else open();
  });
  // Leaving the page stops the reading
  new MutationObserver(() => { if (pane && !pane.isConnected) { if (movie) return close(); stop(); forget(); pane = null; items = []; i = 0; clock(); draw(); }
    if (!box.hidden && state === "stop" && !startFilm && !detail.querySelector(".listen-btn, .prac-pane")) { box.hidden = true; place(cfg.x, cfg.y); }     // nothing to listen to here
  }).observe(detail, { childList: true });
  document.addEventListener("lab-mode", sync);
  document.addEventListener("visibilitychange", () => { if (document.hidden) away(); });
  addEventListener("pagehide", () => { away(); if (synth) synth.cancel(); });
  if (navigator.mediaSession) [["play", () => play()], ["pause", pause], ["stop", stop], ["previoustrack", () => part(-1)], ["nexttrack", () => part(1)], ["seekbackward", () => skip(-10)], ["seekforward", () => skip(10)]].forEach(([a, f]) => { try { navigator.mediaSession.setActionHandler(a, f); } catch (e) { /* not supported */ } });

  if (!cfg.first) { cfg.first = 1; cfg.pin = true; save(); }        // pinned from the start; "Float" is remembered after that
  cfg.speed = cfg.speed || 1;
  cfg.voice = NATURAL.some(([v]) => v === cfg.voice) ? cfg.voice : "af_heart";
  setSpeed(cfg.speed);
  checked.then(() => { if (canNatural && cfg.mode === "natural") mode = "natural"; if (!box.hidden) { fillVoices(); draw(); } });
  window.LabReader = { open: () => { unlock(); open(); }, pause, quiet: () => { if (state !== "stop" && !movie) stop(); }, playing: () => state === "play", voicesOf: () => { dress(); return items.map((it) => [it.who, it.nv, cfg.people !== false && it.who && deviceVoices().length ? (({ v, pitch }) => v && v.name + pitch)(deviceFor({ ...it, tone: "" })) : ""]); }, setCast: (c) => { cast = c || {}; }, from, explain, film, say, close, sync, greet, explains, talks, build, speak, splits };       // from, explain, sync, explains: used by learning.js; the rest: checks from the console
})();
