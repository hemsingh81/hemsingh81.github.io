/* The explainer in Hinglish. The texts come from explain/hi/<page>.json (made with the hinglish skill): Hindi words in their
   own script and English words in Latin letters, so that the voice knows how to say each of them. js/app/highlights.js puts
   them on .prose as .hi = { why, talk }. The words of the fixed sentences below need their sounds too (hinglish.py words) */
import { cfg } from "lab/voice-settings";
import { hindiVoice } from "lab/voices";

// The languages of the explainer. A page without Hinglish texts, or a device without a Hindi voice, stays in English
export const ready = (prose) => !!(prose && prose.hi) && hindiVoice();
export const inEnglish = (prose) => cfg.en !== false || !cfg.hi || !ready(prose);
export const inHinglish = (prose) => !!cfg.hi && ready(prose);
// en and hi: functions that give the sentences. Both languages on: first English, then the same in Hinglish
export const both = (prose, text, en, hi) => {
  const on = inHinglish(prose) && text; return [...(!on || cfg.en !== false ? en() : []), ...(on ? hi(text).map((x) => ({ ...x, lang: "hi" })) : [])];
};
const turns = (list) => { let k = 0; return () => list[k++ % list.length]; };
const ONE = ["अब इस topic को simple language में समझते हैं.", "अब इस concept को एक example के साथ समझते हैं.", "चलिए, इसे step by step समझते हैं.", "तो इसका actual meaning क्या है? देखते हैं.", "अब इसका short explanation सुनिए."];
const TWO = ["अब यही concept Hinglish में.", "चलिए, इसे Hinglish में भी समझते हैं.", "अब same topic, Hinglish में.", "अब इसका Hinglish explanation सुनिए."];
export const phrases = () => {
  const one = turns(ONE), two = turns(TWO);
  return {
    lead: () => (cfg.en !== false ? two() : one()),
    on: turns(["चलिए, next topic पर चलते हैं.", "", "अब आगे continue करते हैं.", ""]),
    recap: () => (cfg.en !== false ? "अब पूरे chapter का summary, Hinglish में." : "Chapter complete करने से पहले, एक बार पूरे chapter का summary सुनिए."),
    fig: turns(["इस diagram में सबसे पहले किस part पर focus करना चाहिए?", "इस diagram को कहाँ से read करना start करें?"]), tab: turns(["इस table में कौन सी information important है?", "इस table को कैसे read करना चाहिए?"]),
  };
};
// Where a person breathes inside a sentence (rules from the user's own reading example): after a finished thought,
// that is a comma behind a Hindi word. A comma inside a list of English words gets nothing extra. → [{ say, gap }]
// The Hindi voices alone sound like a machine: a hit on every word, and every sentence with the same tune. Half of the melody of an
// English voice of the same model repairs that (measured: fewer hits, the voice sinks at the end of a sentence); the person stays the same.
// One tune for questions and examples, one for serious points, one for the rest. Not Nicole: with her the words get unclear
const TUNES = { f: { l: "af_sarah", q: "af_sarah", t: "af_kore", s: "af_kore", k: "af_kore", n: "af_heart" }, m: { l: "am_fenrir", q: "am_fenrir", t: "am_fenrir", n: "am_michael" } };
export const melody = (it) => { const set = TUNES[it.nv[1]]; return [(it.force === 1 && set[it.tone]) || set.n, 0.5]; };
const BREATH = [[/^बिना /, 0.4], [/^और /, 0.25]];
export const breaths = (it) => {
  if (it.lang !== "hi") return [it];
  const list = it.say.split(/(?<=[\u0900-\u097F],|[A-Za-z\u0900-\u097F][:;]) +/);
  const human = (say, gap) => gap * (0.8 + Math.min(0.45, say.length / 220));       // no two pauses alike: a longer one after a longer thought
  return list.map((say, k) => ({ say, gap: k === list.length - 1 ? (it.gap < 0.5 ? human(say, it.gap) : it.gap) : say.length < 14 ? 0.15 : (BREATH.find(([r]) => r.test(list[k + 1])) || [0, 0.3])[1] * human(say, 1), in: k < list.length - 1 }));
};
// For reading: the Hindi words the way people type them (explain/hi/words.json)
let words = null;
export const roman = async (text, V) => {
  words = words || await fetch(`explain/hi/words.json?v=${V}`).then((r) => r.json()).catch(() => ({}));
  return text.replace(/[\u0900-\u097F]+/g, (w) => (words[w] || [w, w])[1]).replace(/(^|[.?!:]\s+|\n)([a-z])/g, (m, a, b) => a + b.toUpperCase());
};
