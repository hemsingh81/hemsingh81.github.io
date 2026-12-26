/* Which voices this computer or phone has */
/* ---------- 4. Voices ---------- */
export const NATURAL = [["af_heart", "Heart · woman, US (best)"], ["af_bella", "Bella · woman, US"], ["af_sarah", "Sarah · woman, US"], ["af_aoede", "Aoede · woman, US"], ["af_kore", "Kore · woman, US"], ["bf_emma", "Emma · woman, UK"], ["bf_isabella", "Isabella · woman, UK"],
  ["am_michael", "Michael · man, US"], ["am_fenrir", "Fenrir · man, US"], ["am_puck", "Puck · man, US"], ["bm_george", "George · man, UK"], ["bm_fable", "Fable · man, UK"]];
// Hinglish: four women explain (names and order chosen by the user; the first one is the standard). Preeti and Alisha are the same person of the first
// model, Alisha with some melody of an English voice; Priya and Ananya come from a second model (83 MB, once). Two men: the teacher and the student
export const HINDI = [["preeti", "Preeti"], ["priya", "Priya"], ["ananya", "Ananya"], ["alisha", "Alisha"]];
export const SPOKEN_BY = { preeti: "hf_beta", alisha: "hf_beta" }, SECOND = /^(priya|ananya)$/;
// Young voices for the student: a grown-up voice, spoken slower and then played faster, so that only the pitch goes up.
// name: [the voice, how much higher, label]
export const YOUNG = { young_boy: ["am_puck", 1.32, "Young boy"], young_girl: ["af_bella", 1.17, "Young girl"] };
export const synth = window.speechSynthesis;
const FUN = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|ralph|kathy|eddy|flo\b|grandma|grandpa|reed|rocko|sandy|shelley/i;
const rank = (v) => (/natural|premium|siri/i.test(v.name) ? 0 : /enhanced|neural/i.test(v.name) ? 1 : /^google/i.test(v.name) ? 2 : /samantha|daniel|karen|rishi|aman|moira|ava|zoe/i.test(v.name) ? 3 : 4);
// Only for phones and browsers that can't run the natural voices: they speak with their own voice, there is nothing to choose
export const deviceVoices = () => (synth ? synth.getVoices().filter((v) => /^en/i.test(v.lang) && !FUN.test(v.name)).sort((a, b) => rank(a) - rank(b)).slice(0, 10) : []);
export const hindiDevice = () => (synth ? synth.getVoices().find((v) => /^hi/i.test(v.lang)) : null);
export const hindiVoice = () => canNatural || !!hindiDevice();
export let canNatural = false;
export const phone = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
export const checked = (async () => {
  if (phone || !navigator.gpu || !navigator.storage || !navigator.storage.getDirectory) return;
  try { canNatural = !!(await navigator.gpu.requestAdapter()); } catch (e) { /* no usable graphics chip */ }
})();
