// Writes learning/explain/ask/site.txt: every word of every heading (and of its first explanation), of every question with a hidden answer (and the start of the answer), and where it stands, so that the
// page can find the right chapter for a question about anything. Loaded only when somebody asks something with the microphone on.
//   node learning/tools/ask-site.mjs          write it (publish.sh does this)
//   node learning/tools/ask-site.mjs ask "how does a cache go stale" [chapter]     try a question, with the words alone
import { readFileSync, writeFileSync, readdirSync, existsSync } from "fs";
const at = (f) => new URL("../" + f, import.meta.url), text = (f) => readFileSync(at(f), "utf8"), json = (f) => (existsSync(at(f)) ? JSON.parse(text(f)) : {});
const load = (f) => import("data:text/javascript;base64," + Buffer.from(text(f)).toString("base64"));
const { words, bare, makeBook } = await load("js/voice/ask-find.js"), { make } = await load("js/voice/ask-make.js");
// Names people ask for that are no keyword yet. A name that stands in no chapter is left out
const MORE = "caching,vector database,SQL injection,OAuth,LLM as a judge,model context protocol|MCP,double-entry ledger,outbox pattern,backpressure,columnstore,chunking,Spark shuffle,Argo CD,MoSCoW,drilling mud,wellhead,settlement file,memoization,Suspense,data mesh,data lake,data warehouse,feature flag,load balancer,API gateway,message broker,event-driven architecture,domain-driven design,bounded context,microservices,modular monolith,clean architecture,hexagonal architecture,design pattern,factory pattern,strategy pattern,observer pattern,singleton,decorator,adapter,repository pattern,unit of work,rate limiting,retry,timeout,connection pool,read replica,replication,partitioning,indexing,normalization,transaction,isolation level,race condition,thread pool,garbage collection,memory leak,async await,lazy loading,code splitting,server-side rendering,virtual DOM,state management,tree shaking,encryption,authentication,authorization,single sign-on,least privilege,cross-site scripting|XSS,penetration testing,observability,monitoring,logging,tracing,incident,post-mortem,chaos engineering,disaster recovery,high availability,scalability,throughput,latency,estimation,story points,sprint,scrum,kanban,retrospective,stakeholder,proposal,agent,multi-agent,tool calling,function calling,context window,semantic search,hybrid search,knowledge graph,human in the loop,evaluation,token,pod,service mesh,sidecar,autoscaling,container,Docker,Pulumi,GitHub Actions,Azure DevOps,CI/CD,continuous integration,continuous delivery,capital markets,anti-money laundering|AML,know your customer|KYC,electronic health record|EHR,interoperability,claims,refinery,pipeline integrity,predictive maintenance,Snowflake,Airflow,dbt,Parquet,streaming,batch processing,change data capture|CDC,star schema,slowly changing dimension";
const common = json("explain/keywords/common.json"), shared = {};
export const chapters = readdirSync(at("notes/")).filter((f) => f.endsWith(".md") && f !== "TEMPLATE.md").map((f) => f.slice(0, -3)).sort();
const count = (s) => s.split(/\s+/).length;
const keysOf = (s) => { const t = s.split("-")[0]; return { ...common, ...(shared[t] = shared[t] || json(`explain/keywords/${t}.json`)) }; };
export const bookOf = (s, keys = true) => make(text(`notes/${s}.md`), json(`explain/${s}.json`), keys ? keysOf(s) : {});
if (process.argv[2] === "ask") {
  const [, , , q, s] = process.argv, b = makeBook(bookOf(s || "sd-caching")); b.rank(bare(q)).slice(0, 4).forEach((r) => console.log(r.s.toFixed(2), r.e.k, r.e.h, "|", r.e.a.slice(0, 160)));
} else if (process.argv[1].endsWith("ask-site.mjs")) {
  const inv = new Map(), head = []; let n = 0;
  for (const s of chapters) {
    const hs = bookOf(s, false).filter((e) => e.k === "h" || (e.k === "q" && count(e.q[0]) > 2)); head.push(`${s} ${hs.length}`);
    for (const e of hs) { const t = new Set(words(e.k === "q" ? e.q.join(" ") : e.h)), w = new Map([...words(e.k === "q" ? `${e.h} ${e.a}` : e.a).map((x) => [x, ""]), ...[...t].map((x) => [x, "!"])]); w.forEach((m, x) => { if (!inv.has(x)) inv.set(x, []); inv.get(x).push([n, m]); }); n++; }
  }
  const out = [head.join(","), ...[...inv].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([w, l]) => { let p = -1; return `${w} ${l.map(([k, m]) => { const d = k - p; p = k; return d.toString(36) + m; }).join(" ")}`; })].join("\n");
  // names.txt: every technical name and in how many chapters it stands, to find a name that was heard wrongly (ask-sound.js)
  const flat = (s) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, " ")} `, all = chapters.map((s) => flat(text(`notes/${s}.md`))), seen = new Map();
  // Which chapters have a word: only the chapters with the rarest word of a name are searched for the whole name
  const has = new Map(); all.forEach((x, i) => new Set(x.split(" ")).forEach((w) => { if (!has.has(w)) has.set(w, []); has.get(w).push(i); }));
  const at1 = (f) => { const l = f.trim().split(" ").map((w) => has.get(w) || []).sort((a, b) => a.length - b.length)[0] || []; return l.filter((i) => all[i].includes(f)); };
  const inPages = (y) => [...at1(flat(y)), ...at1(flat(y).trimEnd() + "s ")];
  const keep = (l) => { const names = l.split("|").map((x) => x.trim()).filter((x) => x && !/[_/]|\w\.\w{3,}/.test(x) && x.length < 40), k = names[0] && flat(names[0]); if (!k || seen.has(k)) return; const n = new Set(names.flatMap(inPages)).size; if (n) seen.set(k, `${names.join("|")}\t${n}`); };
  readdirSync(at("explain/keywords/")).filter((f) => f.endsWith(".json")).forEach((f) => Object.keys(json(`explain/keywords/${f}`)).forEach(keep)); MORE.split(",").forEach(keep);
  // The last line: ordinary words, which are seldom a name that was heard wrongly
  const df = new Map(); all.forEach((x) => new Set(x.split(" ")).forEach((w) => /^[a-z]{2,}$/.test(w) && df.set(w, (df.get(w) || 0) + 1))); const usual = [...df].filter(([w, k]) => k > 35 && !seen.has(` ${w} `)).map(([w]) => w).sort();
  const names = [...seen.values()].sort().join("\n") + "\n\n" + usual.join(" "); if (!existsSync(at("explain/ask/names.txt")) || text("explain/ask/names.txt") !== names) writeFileSync(at("explain/ask/names.txt"), names); console.log(seen.size, "names,", usual.length, "ordinary words,", names.length >> 10, "KB");
  if (!existsSync(at("explain/ask/site.txt")) || text("explain/ask/site.txt") !== out) writeFileSync(at("explain/ask/site.txt"), out); console.log(chapters.length, "chapters,", n, "headings and questions,", inv.size, "words,", out.length >> 10, "KB");
}
