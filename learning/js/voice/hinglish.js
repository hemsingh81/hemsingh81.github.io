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
const ONE = ["चलिए, इसे आसान भाषा में समझते हैं.", "रुकिए, एक example से समझते हैं.", "अब यही बात एकदम सीधे शब्दों में.", "तो इसका असली मतलब क्या है? देखते हैं.", "आराम से सुनिए, ये बिल्कुल मुश्किल नहीं है."];
const TWO = ["अब यही बात Hinglish में.", "चलिए, इसे Hinglish में भी समझ लेते हैं.", "अब वही बात, अपनी भाषा में.", "एक बार Hinglish में भी सुन लेते हैं."];
export const phrases = () => {
  const one = turns(ONE), two = turns(TWO);
  return {
    lead: () => (cfg.en !== false ? two() : one()),
    on: turns(["चलिए, आगे बढ़ते हैं.", "", "ठीक है, आगे चलते हैं.", ""]),
    recap: () => (cfg.en !== false ? "अब पूरा chapter एक बार Hinglish में, थोड़े शब्दों में." : "जाने से पहले, पूरा chapter एक बार फिर, थोड़े शब्दों में. आराम से बैठिए और सुनिए."),
    fig: turns(["इस picture में सबसे पहले क्या देखूँ?", "ये diagram पढ़ना कहाँ से शुरू करूँ?"]), tab: turns(["इस table में मुझे क्या देखना चाहिए?", "ये table कैसे पढ़ूँ?"]),
  };
};
// For reading: the Hindi words the way people type them (explain/hi/words.json)
let words = null;
export const roman = async (text, V) => {
  words = words || await fetch(`explain/hi/words.json?v=${V}`).then((r) => r.json()).catch(() => ({}));
  return text.replace(/[\u0900-\u097F]+/g, (w) => (words[w] || [w, w])[1]).replace(/(^|[.?!:]\s+|\n)([a-z])/g, (m, a, b) => a + b.toUpperCase());
};
