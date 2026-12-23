/* Runs one lab in a worker: the learner's code, then the checks. Also used by
   .claude/skills/labs-and-interviews/check-labs.mjs in Node, so the same rules hold in both.
   In: { kind, code, setup, check }   Out: { step } while loading, then { tests, log, table, error } */
const PG = "https://cdn.jsdelivr.net/npm/@electric-sql/pglite@0.3.14/dist/index.js";
const YAML = "https://cdn.jsdelivr.net/npm/js-yaml@4.1.0/dist/js-yaml.mjs";
const show = (v) => { if (typeof v === "string") return v; if (v instanceof Error) return `${v.name}: ${v.message}`; try { return JSON.stringify(v, (k, x) => (typeof x === "bigint" ? String(x) : x instanceof Map ? [...x] : x instanceof Set ? [...x] : x)) ?? String(v); } catch (e) { return String(v); } };
const same = (a, b) => {
  if (Object.is(a, b)) return true;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return false;
  if (a instanceof Date && b instanceof Date) return +a === +b;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (a instanceof Map || a instanceof Set) return a.constructor === b.constructor && same([...a], [...b]);
  const k = Object.keys(a); return k.length === Object.keys(b).length && k.every((x) => x in b && same(a[x], b[x]));
};
const Async = (async () => {}).constructor;

async function runLab({ kind, code, setup, check }, tell = () => {}) {
  const log = [], list = [], out = { tests: [], log, table: null, error: "" };
  const put = (...a) => { if (log.length < 200) log.push(a.map(show).join(" ")); };
  const kit = {
    test: (name, fn) => { list.push([name, fn]); },
    ok: (c, m) => { if (!c) throw new Error(m || "This isn't true yet."); },
    equal: (a, b, m) => { if (!same(a, b)) throw new Error(`${m ? m + " " : ""}Expected ${show(b)}, but got ${show(a)}.`); },
    wait: (ms) => new Promise((r) => setTimeout(r, ms)),
    console: { log: put, info: put, warn: put, error: put, table: put },
  };
  let db, pre = "";
  try {
    if (kind === "sql") {
      tell("Starting PostgreSQL in your browser. The first time takes a few seconds…");
      const { PGlite } = await import(PG);
      db = await PGlite.create();
      if (setup) await db.exec(setup);
      tell("Running your SQL…");
      const res = await db.exec(code), last = [...res].reverse().find((r) => r.fields && r.fields.length);
      kit.rows = last ? last.rows : [];
      if (last) out.table = { cols: last.fields.map((f) => f.name), rows: last.rows.slice(0, 50).map((r) => last.fields.map((f) => (r[f.name] === null ? "NULL" : r[f.name] instanceof Date ? r[f.name].toISOString().replace("T00:00:00.000Z", "") : show(r[f.name])))), n: last.rows.length };
      kit.sql = code;
      kit.q = async (t) => (await db.query(t)).rows;
      kit.plan = async (t) => (await db.query("explain (costs off) " + t)).rows.map((r) => Object.values(r)[0]).join("\n");
      kit.fails = async (t) => { try { await db.exec(t); return ""; } catch (e) { try { await db.exec("rollback"); } catch (x) { /* no open transaction */ } return e.message || "error"; } };
    } else if (kind === "yaml") {
      tell("Reading your YAML…");
      const m = await import(YAML);
      kit.docs = (m.loadAll || m.default.loadAll)(code).filter((d) => d != null);
      kit.doc = kit.docs[0] || {}; kit.text = code;
      kit.kind = (k) => kit.docs.find((d) => d && d.kind === k) || {};
    } else pre = code + "\n;\n";
    await new Async(...Object.keys(kit), `${pre}${check}`)(...Object.values(kit));
    for (const [name, fn] of list) {
      try { await fn(); out.tests.push({ name, ok: true }); }
      catch (e) { out.tests.push({ name, ok: false, why: e && e.message ? e.message : String(e) }); }
    }
  } catch (e) { out.error = `${e && e.name && e.name !== "error" ? e.name + ": " : ""}${e && e.message ? e.message : e}`; }
  if (db) await db.close().catch(() => {});
  return out;
}
if (typeof WorkerGlobalScope !== "undefined") self.onmessage = async (e) => self.postMessage(await runLab(e.data, (step) => self.postMessage({ step })));
