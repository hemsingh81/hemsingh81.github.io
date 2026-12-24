// Writes learning/explain/ask/site.txt: every word of every heading (and of its first explanation) and where it stands, so that the
// page can find the right chapter for a question about anything. Loaded only when somebody asks something with the microphone on.
//   node learning/tools/ask-site.mjs          write it (publish.sh does this)
//   node learning/tools/ask-site.mjs ask "how does a cache go stale" [chapter]     try a question, with the words alone
import { readFileSync, writeFileSync, readdirSync, existsSync } from "fs";
const at = (f) => new URL("../" + f, import.meta.url), text = (f) => readFileSync(at(f), "utf8"), json = (f) => (existsSync(at(f)) ? JSON.parse(text(f)) : {});
const load = (f) => import("data:text/javascript;base64," + Buffer.from(text(f)).toString("base64"));
const { words, bare, makeBook } = await load("js/voice/ask-find.js"), { make } = await load("js/voice/ask-make.js");
const common = json("explain/keywords/common.json"), shared = {};
export const chapters = readdirSync(at("notes/")).filter((f) => f.endsWith(".md") && f !== "TEMPLATE.md").map((f) => f.slice(0, -3)).sort();
const keysOf = (s) => { const t = s.split("-")[0]; return { ...common, ...(shared[t] = shared[t] || json(`explain/keywords/${t}.json`)) }; };
export const bookOf = (s, keys = true) => make(text(`notes/${s}.md`), json(`explain/${s}.json`), keys ? keysOf(s) : {});
if (process.argv[2] === "ask") {
  const [, , , q, s] = process.argv, b = makeBook(bookOf(s || "sd-caching")); b.rank(bare(q)).slice(0, 4).forEach((r) => console.log(r.s.toFixed(2), r.e.k, r.e.h, "|", r.e.a.slice(0, 160)));
} else if (process.argv[1].endsWith("ask-site.mjs")) {
  const inv = new Map(), head = []; let n = 0;
  for (const s of chapters) {
    const hs = bookOf(s, false).filter((e) => e.k === "h"); head.push(`${s} ${hs.length}`);
    for (const e of hs) { const t = new Set(words(e.h)), w = new Map([...words(e.a).map((x) => [x, ""]), ...[...t].map((x) => [x, "!"])]); w.forEach((m, x) => { if (!inv.has(x)) inv.set(x, []); inv.get(x).push([n, m]); }); n++; }
  }
  const out = [head.join(","), ...[...inv].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([w, l]) => { let p = -1; return `${w} ${l.map(([k, m]) => { const d = k - p; p = k; return d.toString(36) + m; }).join(" ")}`; })].join("\n");
  if (!existsSync(at("explain/ask/site.txt")) || text("explain/ask/site.txt") !== out) writeFileSync(at("explain/ask/site.txt"), out); console.log(chapters.length, "chapters,", n, "headings,", inv.size, "words,", out.length >> 10, "KB");
}
