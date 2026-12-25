/* A technical word that was heard wrongly: "scubaneth" -> "Kubernetes", "Trump injection" -> "prompt injection".
   Compares how words sound, not how they are written. The names come from explain/ask/names.txt (the keywords, tools/ask-site.mjs writes it) */
const LETTER = { a: "E", b: "bI", c: "sI", d: "dI", e: "I", f: "Ef", g: "jI", h: "EC", i: "AI", j: "jE", k: "kE", l: "El", m: "Em", n: "En", o: "O", p: "pI", q: "kU", r: "Ar", s: "Es", t: "tI", u: "U", v: "vI", w: "dblU", x: "Eks", y: "vAI", z: "zEd" };
const NUM = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
// Letters -> sounds, rough, first rule that fits. Capitals are vowels and C (ch), S (sh)
const RULES = [["tion", "Sn"], ["sion", "Sn"], ["cian", "Sn"], ["ture", "CUr"], ["ough", "O"], ["augh", "O"], ["igh", "AI"], ["eigh", "E"], ["sch", "sk"], ["tch", "C"], ["dge", "j"], ["que$", "k"], ["ph", "f"], ["sh", "S"], ["ch", "C"], ["ck", "k"], ["gh", ""], ["th", "t"], ["wh", "v"], ["^wr", "r"], ["^kn", "n"], ["^ps", "s"], ["qu", "kv"], ["ce$", "s"], ["ge$", "j"], ["x", "ks"], ["ng$", "ng"],
  ["ee", "I"], ["ea", "I"], ["ie", "I"], ["oo", "U"], ["ou", "AU"], ["ow", "O"], ["oa", "O"], ["ai", "E"], ["ay", "E"], ["ey", "E"], ["ei", "E"], ["au", "O"], ["aw", "O"], ["ew", "U"], ["ue$", "U"], ["y$", "I"], ["ci", "sI"], ["ce", "sE"], ["cy", "sI"], ["^y", "y"], ["y", "I"], ["c", "k"], ["q", "k"], ["w", "v"], ["a", "A"], ["i", "I"], ["o", "O"], ["u", "A"]].map(([a, b]) => [new RegExp((a[0] === "^" ? "" : "^") + a), a[0] === "^", b]);
const memo = new Map();
const word = (w) => {
  if (memo.has(w)) return memo.get(w); let s = w.replace(/(.)\1/g, "$1"), out = "", at = 0;
  // A silent e at the end makes the vowel before it long
  s = s.replace(/([aeiou])([^aeiouy])e(s?)$/, (_, v, c, x) => ({ a: "ay", e: "ee", i: "igh", o: "oa", u: "oo" })[v] + (c === "c" ? "s" : c === "g" ? "j" : c) + x).replace(/([^aeiou])e$/, (m, c, k) => (k > 0 && /[aeiouy]/.test(s.slice(0, k)) ? c : m));
  while (s) { const r = RULES.find(([re, first]) => (!first || !at) && re.test(s)), m = r ? s.match(r[0])[0] : s[0]; out += r ? r[2] : m === "e" ? "E" : m; s = s.slice(m.length); at++; }
  memo.set(w, out); return out;
};
const spell = (w) => [...w.toLowerCase()].map((c) => LETTER[c] || word(NUM[c] || "")).join("");
// The ways a phrase may sound: capitals and words without a vowel also letter by letter
export const sounds = (text) => {
  let forms = [""]; const ws = text.replace(/([a-z])([A-Z][a-z])/g, "$1 $2").replace(/\b([A-Za-z])\.(?=[A-Za-z]\b)/g, "$1").replace(/\.?js\b/gi, " JS").replace(/[^A-Za-z0-9]+/g, " ").trim().split(" ");
  for (const w of ws) {
    const l = w.toLowerCase(), caps = /^[A-Z0-9]{2,}s?$/.test(w) || /[0-9]/.test(w) || w.length === 1, odd = !/[aeiouy]/.test(l) || w.length < 6 && /[A-Z]/.test(w.slice(1)) || w.length === 1, both = caps || odd ? (/[aeiouy]/.test(l) && w.length > 2 ? [spell(w), word(l.replace(/[0-9]/g, ""))] : [spell(w)]) : [word(l)];
    forms = forms.flatMap((f) => both.map((b) => f + b)).slice(0, 6);
  }
  return [...new Set(forms)].filter(Boolean);
};
const VOWEL = /[AEIOU]/, NEAR = {}; for (const g of ["pbfv", "td", "kgC", "szSCj", "mn", "lr", "vb", "jy", "dl", "tk", "dr"]) for (const a of g) for (const b of g) if (a !== b) NEAR[a + b] = 0.45;
const cost = (a, b) => (a === b ? 0 : VOWEL.test(a) && VOWEL.test(b) ? 0.25 : NEAR[a + b] || 1), gap = (a) => (VOWEL.test(a) ? 0.35 : /[hyrv]/.test(a) ? 0.5 : 0.8);
// 0 = the same sound, 1 = nothing in common
export const apart = (a, b, most = 9) => {
  let row = [0]; for (let j = 0; j < b.length; j++) row.push(row[j] + gap(b[j])); const all = Math.max(row[b.length], [...a].reduce((s, c) => s + gap(c), 0));
  for (let i = 0; i < a.length; i++) { const n = [row[0] + gap(a[i])]; let low = n[0]; for (let j = 0; j < b.length; j++) { const v = Math.min(n[j] + gap(b[j]), row[j + 1] + gap(a[i]), row[j] + cost(a[i], b[j])); n.push(v); if (v < low) low = v; } if (low / all > most) return 1; row = n; }
  return row[b.length] / all;
};
const plain = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
// Names that are said as a word, not letter by letter
const SAID = { rbac: "are back", yarp: "yarp", sql: "sequel", fhir: "fire", json: "jason", waf: "waff", dora: "dora", cicd: "see eye see dee", pkce: "pixie", moscow: "moscow", saga: "saga" };
// Words around a name: a name never begins or ends with them
const AROUND = new Set("what why who whom when where which how is are was were do does did can could should would will the a an this that these those i we they he she explain explains explained chapter chapters teach tell me about between and in of for to with on from use used using need work works happen happens difference mean means give example show open please know learn help stop prepare estimate pattern story".split(" "));
// text: one name per line, "name|other name<tab>in how many chapters"; then an empty line and the ordinary words of the chapters
export const makeSounds = (text) => {
  const list = [], known = new Set();
  const [lines, rest = ""] = text.split("\n\n"), usual = new Set(rest.split(" "));
  lines.split("\n").forEach((l) => { const [names, n] = l.split("\t"), all = names.split("|"); all.forEach((name) => { known.add(plain(name)); const k = plain(name).replace(/ /g, ""); [...sounds(name), ...(SAID[k] ? sounds(SAID[k]) : [])].forEach((s) => list.push({ name: all[0], as: name, s, less: 0.022 * Math.log2(1 + Math.min(+n, 60)) })); }); });
  const is = (s) => known.has(plain(s)) || known.has(plain(s).replace(/s$/, "")) || known.has(plain(s).replace(/ /g, ""));
  const seen = new Map();
  // The names that sound like this phrase, best first: [{ name, d }], d about 0 (the same) to 1
  const like = (x) => {
    if (seen.has(x)) return seen.get(x); const best = new Map();
    sounds(x).forEach((s) => { if (s.length < 3) return; for (const e of list) { if (Math.abs(e.s.length - s.length) > 4) continue; const d = apart(s, e.s, 0.5) + 0.5 / Math.min(s.length, e.s.length) - e.less, o = best.get(e.name); if (d < 0.6 && (!o || d < o.d)) best.set(e.name, { name: e.name, as: e.as, d, by: x }); } });
    const r = [...best.values()].sort((a, b) => a.d - b.d).slice(0, 4); if (seen.size > 300) seen.clear(); seen.set(x, r); return r;
  };
  return {
    known: is, like,
    // The longest name in a sentence, or ""
    inside(text) { const ws = text.replace(/[?!,.]/g, " ").trim().split(/\s+/); for (let n = 4; n > 0; n--) for (let a = 0; a + n <= ws.length; a++) { const x = ws.slice(a, a + n).join(" "); if ((n > 1 || x.length > 2 && !usual.has(x.toLowerCase()) && !AROUND.has(x.toLowerCase())) && is(x)) return x; } return ""; },
    // A whole sentence, as it was heard (and other ways it may have been heard): which name was perhaps meant? [{ name, d, by, text }]
    fix(said, all = 0.12) {
      const out = new Map();
      said.slice(0, 4).forEach((text, k) => {
        const ws = text.replace(/[?!,]/g, " ").trim().split(/\s+/), low = ws.map((w) => w.toLowerCase()), sure = new Set();
        // Words that already are a name stay as they are ("service bus", "Cosmos DB")
        for (let n = 5; n > 0; n--) for (let a = 0; a + n <= ws.length; a++) if ((n > 1 || !AROUND.has(low[a])) && is(ws.slice(a, a + n).join(" ")) && (n > 1 || ws[a].length > 3 || /^[A-Z0-9]+$/.test(ws[a]))) for (let k = a; k < a + n; k++) sure.add(k);
        for (let a = 0; a < ws.length; a++) for (let b = a + 1; b <= Math.min(ws.length, a + 5); b++) {
          if ((AROUND.has(low[a]) || AROUND.has(low[b - 1]) && b - a > 1) && !(all < 0.1 && b - a > 1 && b - a === ws.length)) continue; if ([...sure].some((k) => k >= a && k < b)) continue; const by = ws.slice(a, b).join(" ");
          // What is left over at the sides was heard too: a part of a word is a weak sign
          const left = low.slice(b).filter((w) => !AROUND.has(w)).length, right = low.slice(0, a).filter((w) => !AROUND.has(w)).length;
          const own = low.slice(a, b).filter((w) => usual.has(w) || AROUND.has(w)).length === b - a ? all : 0;          // all are ordinary words
          like(by).slice(0, 2).forEach((r) => { const d = r.d + own + 0.015 * k + 0.05 * Math.min(2, left + right), o = out.get(r.name); if (!o || d < o.d) out.set(r.name, { ...r, d, rest: left + right, text: [...ws.slice(0, a), r.as, ...ws.slice(b)].join(" ") }); });
        }
      });
      // The name must be what the sentence is about, or sound nearly the same
      return [...out.values()].filter((x) => x.d < (x.rest ? (x.rest > 1 ? 0.02 : 0.24) : 0.36)).sort((x, y) => x.d - y.d).slice(0, 4);
    },
  };
};
