/* Makes the answer book of any chapter, out of what is there already: the text of the chapter (notes/<slug>.md), its spoken explanations
   (explain/<slug>.json) and the keywords. Nothing is written for it, and the page never says anything that doesn't stand there.
   The same code runs in the browser and in tools/ask-site.mjs, so it must not use the page.
   An entry: { k: kind, h: heading, id: key of the heading, q: [questions it answers], a: answer, s: simpler, eg: example, more } */
const DULL = /^(?:words you need|sources|references|next steps|what next\??|further reading|where to go deeper|contents|table of contents)$/i;
// Things nobody should do: the answer must say so, or a mistake would sound like advice
const BAD = /^(?:red flags?|common (?:mistakes?|traps?|errors?)|typical traps?|mistakes?|the mistake|(?:a )?weak(?: \w+)?|pitfalls?|anti-?patterns?|myths?|many people (?:say|think|believe))\b/i, BAD_PART = /\b(?:common mistakes|anti-?patterns?|pitfalls|traps|red flags|myths)\b/i;
const OPTION = /^\s*(?:[-*+]\s+)?(?:\*\*)?\(?[A-Ea-e][.)](?:\*\*)?\s/;                    // the choices of a decision: a wrong one is no answer
// A question in bold or in quotation marks at the start of a paragraph, and what stands behind it. Not a talk in a story ("Why not?" asks Rohan)
const ASK = { exec: (b) => { const m = /^\*\*["“]?([^*\n"”]{8,240}\?)["”]?\*\*\s*([\s\S]*)$/.exec(b) || /^(?:\*\*The questions?:\*\*\s*)?["“]([^"”\n]{12,240}\?)["”]\s+(?!\p{L}+ (?:asks|says|asked|said|wants|looks|smiles|laughs|nods)\b)(\p{Lu}[^"“]{60,})$/su.exec(b); return m; } };
export const key = (s) => s.toLowerCase().replace(/<[^>]+>/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
// Markdown -> plain words that can be spoken
export const clean = (s) => s
  .replace(/<br\s*\/?>/gi, ". ").replace(/<[^>]+>/g, " ").replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/https?:\/\/\S+/g, "")
  .replace(/`([^`]*)`/g, (m, c) => c.replace(/\*/g, "\u2217").replace(/_/g, "\u2017")).replace(/\*{2,3}/g, "").replace(/(^|[^\w*])\*(?=\S)([^*\n]+?)\*(?!\w)/g, "$1$2").replace(/(^|\W)_{1,2}(?=\S)([^_\n]+?)_{1,2}(?!\w)/g, "$1$2").replace(/\u2217/g, "*").replace(/\u2017/g, "_").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/^\s*(?:>\s*)+/gm, "").replace(/^\s*\[!\w+\]\s*/gm, "").replace(/[\p{Extended_Pictographic}\u{FE0F}]/gu, "").replace(/\s+/g, " ").replace(/ ([.,;:!?])/g, "$1").replace(/([.!?:])\.(?=\s|$)/g, "$1").trim().replace(/^[.,;:]\s*/, "");
const plainTitle = (t) => clean(t).replace(/^(?:\d+(?:\.\d+)*\s*[.·):]\s*|(?:Q|Step |Part |Phase )\w+\s*[·:.]\s*)/i, "");
export const sentences = (t) => t.match(/[^.!?]+(?:[.!?]+(?=["”')]*(?:\s|$))["”')]*|$)|[^\s]+/g)?.map((x) => x.trim()).filter(Boolean) || [];
const count = (t) => t.split(/\s+/).length;
// Pieces of about 45 words that can be said in one breath; never cut inside a sentence
const pack = (list, most = 48) => { const out = []; let c = ""; list.forEach((x) => { if (c && count(c) + count(x) > most) { out.push(c); c = ""; } c = c ? c + " " + x : x; }); if (c) { if (out.length && count(c) < 9) out[out.length - 1] += " " + c; else out.push(c); } return out; };
const dot = (t) => (!t || /[.!?:"”]$/.test(t) ? t : t.replace(/[;,]$/, "") + ".");

export const make = (md, why = {}, words = {}) => {
  const out = [], push = (e) => { e.a = e.a && e.a.replace(/^[\s.,;:]+/, ""); if (e.a && count(e.a) > 3) out.push(e); };
  let text = md.replace(/^---\n[\s\S]*?\n---\n/, "").replace(/<!--[\s\S]*?-->/g, "").replace(/^```[\s\S]*?^```/gm, "\n\n").replace(/^~~~[\s\S]*?^~~~/gm, "\n\n").replace(/<svg[\s\S]*?<\/svg>/gi, "").replace(/<style[\s\S]*?<\/style>/gi, "");
  let h = "", id = "", dull = false, up = "", before = "", rest = null, was = -1; const seen = new Set();
  // Short paragraphs of one part are put together, or an answer would be half a thought
  const flush = () => {
    if (rest && rest.ask && rest.l.length) { const l = pack(rest.l, 60); push({ k: "q", h: rest.h, id: rest.id, q: [rest.ask], a: l[0], more: l.slice(1, 3).join(" "), full: l.slice(0, 4).join(" ") }); rest.l = l.slice(4); }
    if (rest) pack(rest.l).forEach((a, k) => push({ k: "p", h: rest.h, id: rest.id, q: [], a: rest.bad && (k || !BAD.test(a)) ? `${rest.bad}: ${a}` : a })); rest = null; };
  // Questions with hidden answers
  text = text.replace(/<details[^>]*>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/gi, (m, q, a) => {
    // "Also asked as": other ways to ask the same, which are no part of the answer
    let also = []; a = a.replace(/\n\*Also asked as: (.+)\*\s*$/, (x, l) => { also = l.split(" · ").map((y) => clean(y).replace(/^["“]|["”]$/g, "")); return "\n"; });
    const ask = clean(q).replace(/^(?:Q?\d+[.):]?|Question \d+[.:]?)\s*/i, ""), ans = pack(a.split(/\n\s*\n|\n(?=\s*[-*\d])/).flatMap((x) => sentences(dot(clean(x.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, ""))))), 60);
    return ans.length ? `\n\n@@Q${JSON.stringify([ask, ans, also])}\n\n` : "\n\n";
  });
  const blocks = text.split(/\n\s*\n|\n(?=#{1,6} )|(?<=^#{1,6} .*)\n/m).map((x) => x.trim()).filter(Boolean);
  for (let [n, b] of blocks.entries()) {
    const m = /^(#{1,6}) (.+)$/.exec(b);
    if (m) {
      h = plainTitle(m[2]); id = key(clean(m[2])); flush(); before = ""; dull = DULL.test(h); if (m[1].length < 4) up = h; else if (up) h = `${up}: ${h}`; if (dull || m[1].length < 2) continue;
      const w = why[id]; if (!w || seen.has(id)) continue; seen.add(id);
      const [idea, eg, eg2] = w.split("\n"); push({ k: "h", h, id, q: [plainTitle(m[2])], a: idea, eg, more: eg2 || "" }); continue;
    }
    if (b.startsWith("@@Q")) { let [q, a, also] = JSON.parse(b.slice(3)); if (count(q) < 4) { q = before; if (rest && was >= 0 && /\?["”)]?$/.test(q)) rest.l.length = Math.min(rest.l.length, was); } if (!q) continue; flush();   // the question itself is no answer
      push({ k: "q", h, id, q: [q, ...also], also: also.length, a: a[0], more: a.slice(1, 3).join(" "), full: a.join(" ") }); continue; }
    // A question in bold with an open answer under it: "**What if the disk is full?** ...". With a hidden answer after it, it is handled above
    const open = !dull && ASK.exec(b); if (open && !blocks.slice(n + 1, n + 3).some((x) => x.startsWith("@@Q"))) { flush(); rest = { h, id, l: [], bad: "", ask: clean(open[1]).replace(/^(?:Q?\d+[.):]?|Q:|Question \d+[.:]?)\s*/i, "") }; b = open[2].trim().replace(/^A: /, ""); if (!b) continue; }
    before = clean(b).replace(/^(?:Q?\d+[.):]?|Question \d+[.:]?)\s*/i, ""); if (count(before) > 60) before = sentences(before).slice(-2).join(" ");
    if (dull || /^(?:[-*_]\s*){3,}$/.test(b) || OPTION.test(b)) continue;
    if (/^\|/.test(b)) { flush();                         // a table: each row is one answer, with the names of the columns where they help
      const rows = b.split("\n").filter((r) => /^\s*\|/.test(r)).map((r) => r.trim().replace(/^\||\|$/g, "").split(/(?<!\\)\|/).map(clean)), head = rows[0];
      rows.slice(2).forEach((r) => { if (!r[0] && !r[1]) return; push({ k: "p", h, id, q: [], a: (BAD_PART.test(h) ? `${h}: ` : "") + dot(r.map((x, i) => (x && x !== "-" && x !== "—" ? (i ? `${head[i] && head.length > 2 ? head[i].replace(/[.…:]+$/, "") + ": " : ""}${x}` : /^[\d#.]+$/.test(x) ? "" : x) : "")).filter(Boolean).map((x) => x.replace(/[.;:]$/, "")).join(". ")) }); }); continue;
    }
    const list = b.split(/\n(?=\s*(?:>\s*)*(?:[-*+]|\d+[.)])\s)/).flatMap((x) => { const mark = /^\s*(?:>\s*)*(?:[-*+]|\d+[.)])\s+(?:\[[ x]\]\s*)?/, c = clean(x.replace(mark, "")); return !c ? [] : mark.test(x) ? [dot(c)] : sentences(dot(c)); });
    // "Red flags: ..." and the list after it stay apart from the good advice around them
    const label = BAD.exec(clean(b)), bad = label ? clean(b).split(/[:.]/)[0].slice(0, 40) : rest && rest.open ? rest.bad : BAD_PART.test(h) ? h : ""; if (rest && rest.bad !== bad) flush();
    rest = rest || { h, id, l: [], bad }; was = rest.l.length; rest.open = !!label && count(clean(b)) < 9; rest.l.push(...list.filter((x) => /\p{L}/u.test(x)));
  }
  flush();
  // The keywords the chapter uses
  for (const [names, a] of Object.entries(words)) { const l = names.split("|").map((n) => n.trim()), n = l.find((x) => new RegExp(`(?<![\\w-])${x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:e?s)?(?![\\w-])`, /[A-Z]/.test(x) ? "" : "i").test(md)); if (n) push({ k: "k", h: "", id: "", q: l.map((x) => `what is ${x}`), a: a.replace(/\n/g, " ") }); }
  return out;
};
