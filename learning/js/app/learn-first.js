/* Which section teaches the answer of a question? Under every interview question: "Learn this first" and the section that explains it.
   At the end of a chapter: the questions you can answer now. explain/teach/<page>.json is written by tools/build-teach.py:
   { q: { "<id of the question>": [[page, id of the section, its heading]] }, a: [[page, id, question]] } */
import { V, esc, bySlug } from "lab/core";

const got = new Map();
export const teachOf = (page) => { if (!got.has(page)) got.set(page, fetch(`explain/teach/${page}.json?v=${V}`).then((r) => (r.ok ? r.json() : null)).catch(() => null)); return got.get(page); };
const links = (l) => l.filter(([p]) => bySlug.has(p)).map(([p, id, h]) => `<a href="#${p}${id ? `/${id}` : ""}">${esc(h || bySlug.get(p).title)}<small>${esc(bySlug.get(p).track.title)} · ${esc(bySlug.get(p).title.replace(/^(Ch \d+) · .*/, "$1"))}</small></a>`).join("");
export const firstLine = (l) => { const h = l && links(l); return h ? `<p class="learn-first"><span>Learn this first</span>${h}</p>` : ""; };

export const learnFirst = (t, pane, prose) => {
  if (!t) return;
  Object.entries(t.q || {}).forEach(([id, l]) => { const h = prose.querySelector(`#${CSS.escape(id)}`); if (h) h.insertAdjacentHTML("afterend", firstLine(l)); });
  const box = t.a && t.a.length && pane.querySelector(".done-box"), item = ([p, id, q]) => `<li><a href="#${p}${id ? `/${id}` : ""}">${esc(q)}</a></li>`;
  if (box) box.insertAdjacentHTML("beforebegin", `<div class="can-answer"><p><b>Questions you can answer now</b></p><ul>${t.a.slice(0, 5).map(item).join("")}</ul>${t.a.length > 5 ? `<details><summary>${t.a.length - 5} more</summary><ul>${t.a.slice(5).map(item).join("")}</ul></details>` : ""}</div>`);
};

// Short stops: single sections of other chapters that a path needs before a question page (explain/teach/paths.json: { path: { "<question page>": [[page, id, heading, minutes]] } })
export const stopsOf = (path, page) => teachOf("paths").then((t) => ((t && t[path]) || {})[page] || []);
export const stopsBox = (l) => { const n = l.length, m = l.reduce((a, s) => a + s[3], 0); return n ? `<details class="stops"><summary>First read ${n === 1 ? "this short section" : `these ${n} short sections`} (about ${m} minute${m === 1 ? "" : "s"})</summary><div>${links(l)}</div></details>` : ""; };
