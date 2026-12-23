/* Cuts the open chapter into its lessons (10 to 15 minutes each). Where they start comes from lessons/<page>.json,
   made by tools/build-lessons.py. The lessons together are the whole chapter: nothing is left out */
import { V } from "lab/core";

export const DULL = /^(learning objectives|in short|words you need|check your|check yourself|summary|sources|references|key takeaways|interview corner|next steps|where to go next|what next|learning path|previously on|mini-challenges|rapid-fire)/i;
export const title = (h) => { const c = h.cloneNode(true); c.querySelectorAll("button").forEach((b) => b.remove()); return c.textContent.trim(); };
export const plain = (t) => t.replace(/^(\d+(\.\d+)+\s+|(Q|Step |Part )?\d+([.):]\s+|\s*·\s*))/, "");
export const sizeOf = (e) => e.textContent.split(/\s+/).filter(Boolean).length * (e.matches("pre") ? 0.5 : 1);

const files = new Map();
const file = (name) => { if (!files.has(name)) files.set(name, fetch(`lessons/${name}.json?v=${V}`).then((r) => (r.ok ? r.json() : null)).catch(() => { files.delete(name); return null; })); return files.get(name); };
export const lessonsOf = (slug) => file(slug);                 // [[start, title, minutes to listen, minutes to read], ...]
export const lessonIndex = () => file("index");                // { page: [number of lessons, minutes] }

// Every heading with the name it has in the lesson file
const headings = (prose) => {
  const at = new Map(), seen = {}; let above = "", n4 = 0;
  prose.querySelectorAll("h2, h3, h4").forEach((h) => {
    if (h.tagName === "H4") return void at.set(`h-${above}/${++n4}`, h);
    const id = h.id.replace(/^h-/, ""), n = seen[id] = (seen[id] || 0) + 1;
    above = id + (n > 1 ? "~" + n : ""); n4 = 0; at.set("h-" + above, h);
  });
  return at;
};
// One lesson: { id, name, listen, read, els: its parts of the page, heads: its headings, w: words }
export const cut = (prose, plan) => {
  const at = headings(prose), kids = [...prose.children], starts = new Map([[kids[0], plan[0]]]);
  plan.slice(1).forEach((l) => { let e = at.get(l[0]); while (e && e.parentElement !== prose) e = e.parentElement; if (e && !starts.has(e)) starts.set(e, l); });
  const out = [];
  kids.forEach((e) => {
    const l = starts.get(e);
    if (l) out.push({ id: l[0], name: l[1], listen: l[2], read: l[3], els: [], heads: [], w: 0 });
    const p = out[out.length - 1];
    p.els.push(e); p.w += sizeOf(e);
    p.heads.push(...(/^H[234]$/.test(e.tagName) ? [e] : e.querySelectorAll("h2, h3, h4")));
  });
  return out;
};
