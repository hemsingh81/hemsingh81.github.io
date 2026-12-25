/* Keywords: a name like "Azure Front Door" is explained in one or two sentences, where the page uses it first.
   The texts are in explain/keywords/<track>.json and common.json, on .prose as .words. A key can have more names: "Azure Front Door|Front Door".
   A name with a capital letter must be written like that on the page (made with the keyword-aloud skill) */
import { withStudent } from "lab/conversation";
import { speak } from "lab/speech-text";

const ASK = [(n) => `Wait, ${n}? What's that?`, (n) => `Sorry, what does ${n} mean?`, (n) => `And ${n}?`, (n) => `Quick question. ${n}?`, (n) => `Can you tell me what ${n} means?`, (n) => `Hold on. ${n}?`];
const MOST = 3, QUIET = /^(learning objectives|check yourself|check your (understanding|knowledge)|key takeaways|sources|references|next steps)$/;
const made = new WeakMap();                      // the texts of a page -> how to find their names
const finder = (dict) => {
  if (made.has(dict)) return made.get(dict);
  const names = Object.keys(dict).flatMap((k) => k.split("|").map((n) => [n.trim(), k])).filter(([n]) => n).sort((a, b) => b[0].length - a[0].length);
  const any = (l) => l.length && l.map(([n]) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"), re = (l, f) => any(l) && new RegExp(`(?<![\\w-])(${any(l)})(?:e?s)?(?![\\w-])`, f);
  const big = names.filter(([n]) => /[A-Z]/.test(n)), small = names.filter(([n]) => !/[A-Z]/.test(n));
  const f = { res: [re(big, "g"), re(small, "gi")].filter(Boolean), key: new Map(names) };
  made.set(dict, f); return f;
};
export const keywords = (pane, talk) => {
  const prose = pane.querySelector(".prose"), dict = prose && prose.words, F = dict && finder(dict), done = new Set(); let queue = [], quiet = false, asked = 0;
  const scan = (text) => { const out = []; if (F) F.res.forEach((re) => { for (const m of text.matchAll(re)) out.push({ k: F.key.get(m[1]) || F.key.get(m[1].toLowerCase()), name: m[1], at: m.index, end: m.index + m[0].length }); }); return out.filter((x) => !out.some((y) => y !== x && y.at <= x.at && y.end >= x.end && y.end - y.at > x.end - x.at)).sort((a, b) => a.at - b.at); };
  return {
    rest(section) { quiet = QUIET.test(section); },
    know(text) { scan(text).forEach((x) => done.add(x.k)); },
    // from: where this text starts in el; none for a table row
    seek(text, el, from) {
      if (quiet || !F || !el.closest(".prose") || /^H\d$/.test(el.tagName)) return;
      scan(text).forEach((x) => {
        if (done.has(x.k) || queue.some((q) => q.k === x.k)) return;
        if (/^\s*\((?:\S+\s+){3,}/.test(text.slice(x.end))) return void done.add(x.k);          // the page explains it itself, in brackets
        queue.push({ ...x, el, s: from == null ? null : from + x.at, e: from == null ? null : from + x.end });
      });
    },
    tell(items) {
      queue.splice(0, MOST).forEach((q, n) => {
        done.add(q.k); const t = { s: q.s, e: q.e, kw: true, brk: true };
        if (!n && withStudent()) items.push({ ...t, el: q.el, ex: true, top: true, say: ASK[asked++ % ASK.length](speak(q.name)), gap: 0.3, role: "S" });
        items.push(...talk(q.el, dict[q.k], { ...t, gap: 0.6, role: "K", word: q.name, means: dict[q.k] }));
      });
    },
    drop() { queue = []; },
  };
};
