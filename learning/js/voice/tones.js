/* Tones of voice: warm, lively, curious, tense, calm, serious, main point */
/* Tone: how a sentence is said. A teacher slows down for the main point, lowers the voice for a danger and lifts it for a
   question. The topic's own tone comes from the page's texts ("tone:<topic>", made by the voice-tone skill) and is used at
   half strength; a sentence that shows its tone itself comes first.
   mix: which voice's melody is mixed in, for women's and men's voices; the voice itself stays the same person */
export const TONES = {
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
  // Hinglish: \b knows no Hindi letters, so a space ends the word
  ["k", /^(इसलिए|एक important point|Exactly|तो इस chapter)|^(तो )?(याद रखिए|असली बात|सबसे ज़रूरी बात|एक बात पक्की)|^तो (पहले|कुछ भी|ये मत|पूरी तरह|एक-एक layer|इस map|अगली बार)/],
  ["s", /^(ध्यान (दीजिए|रखिए)|संभलकर|यहाँ गलती|गलती यहीं)/],
  ["l", /^(मान लीजिए|(इसे|इस बात को) एक |Example के लिए|अब (एक|इसी बात को एक) (real|practical|simple|software)|एक example|जैसे,? )/],
  ["k", /^(so,? |and |but |now,? )?(please )?(remember|keep this|the (main|key|most important|important|big) (point|idea|thing|lesson|message)|in (one|a single) sentence|in short|the lesson|that's the (cause|root|lesson|whole idea|main)|here's the (point|key))\b/i],
  ["s", /^(but |so,? |and )?(be careful|careful|be warned|watch out|warning|caution|danger|the (danger|risk|trap)|never |don't ever|a common mistake|this is dangerous)|\b(very dangerous|must never)\b/i],
  ["l", /^(so,? |now,? |and )?(imagine|picture (a|an|the|this|your)|think of|for (example|instance)|let's (say|imagine|play)|suppose|here's (an|a|another) (example|story|picture))\b|!["”')]*$/i],
  ["w", /^(hello|welcome|well done|great|good (work|job)|don't worry|that's (normal|fine|okay)|take a short break|you can do)\b|\bwell done\b/i],
];
export const cue = (say) => (CUES.find(([, r]) => r.test(say)) || [])[0];
export const setTones = (pane, items) => {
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
