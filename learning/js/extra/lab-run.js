/* Runs one lab in a worker: the learner's code, then the checks. Also used by
   .claude/skills/labs-and-interviews/check-labs.mjs in Node, so the same rules hold in both.
   In: { kind, code, setup, check }; Python on a page: { kind, cells, upto, setup }   Out: { step } while loading, then { tests, log, table, error } */
const PG = "https://cdn.jsdelivr.net/npm/@electric-sql/pglite@0.3.14/dist/index.js";
const YAML = "https://cdn.jsdelivr.net/npm/js-yaml@4.1.0/dist/js-yaml.mjs";
const PYO = "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/";
/* Python: real CPython (Pyodide), about 14 MB with pandas, loaded on the first run. The learner's code is a "file" with its own name (your code, block 3),
   so an error message looks like the one on their own computer; lines from inside the libraries are left out. */
const PY = String.raw`
import ast, base64, contextlib, importlib, io, json, linecache, logging, os, re, runpy, shlex, shutil, sys, traceback, warnings
sys.dont_write_bytecode = True
os.environ["MPLBACKEND"] = "AGG"; warnings.filterwarnings("ignore", message=".*non-interactive.*")
class Out(io.StringIO):
    def write(self, s):
        if self.tell() > 40000: raise RuntimeError("Your code printed too much, so it was stopped. Is there a loop that never ends?")
        return super().write(s)
MINE = set()
def tidy(e):
    te = traceback.TracebackException(type(e), e, e.__traceback__); x = te
    while x:
        mine = [f for f in (x.stack or []) if f.filename in MINE or f.filename.startswith("/work/")]
        x.stack = traceback.StackSummary.from_list(mine) if mine else None
        x = x.__cause__ or x.__context__
    return "".join(te.format()).strip()
def forget():
    # the learner's own modules: a new program reads its files again
    for n in [n for n, m in list(sys.modules.items()) if (getattr(m, "__file__", None) or "").startswith("/work/")]: del sys.modules[n]
    importlib.invalidate_caches(); linecache.checkcache()
@contextlib.contextmanager
def fresh(argv):
    # what a new program begins with: its own words after the name, no old modules, no old log settings
    root, old = logging.getLogger(), (sys.argv, dict(sys.modules), logging.getLogger().handlers[:], logging.getLogger().level)
    sys.argv = argv; root.handlers[:] = []; root.setLevel(logging.WARNING); forget()
    try: yield
    finally:
        forget(); sys.argv = old[0]; root.handlers[:] = old[2]; root.setLevel(old[3])
        sys.modules.update({n: m for n, m in old[1].items() if (getattr(m, "__file__", None) or "").startswith("/work/")})
def shell(line, ns):
    # "!python NAME ..." of a Jupyter notebook: starts the file as a program of its own, and leaves its exit code in _exit_code; "!pytest ..." runs the tests
    w, code = shlex.split(line, comments=True), 0
    if w[:1] == ["pytest"]:
        import pytest
        os.environ["COLUMNS"] = "80"
        with fresh(w): code = int(pytest.main(w[1:]))
        ns["_exit_code"] = code; return
    if w[:1] != ["python"] or len(w) < 2: raise RuntimeError("Here, a line that begins with ! can only start a Python file or the tests, for example: !python khoya.py")
    with fresh(w[1:]):
        try: runpy.run_path(os.path.abspath(w[1]), run_name="__main__") if os.path.exists(w[1]) else print(f"python: can't open file '{w[1]}': No such file or directory") or sys.exit(2)
        except SystemExit as e:
            code = e.code if isinstance(e.code, int) else 0 if e.code is None else 1
            if isinstance(e.code, str): print(e.code)
        except BaseException as e: code = 1; print(tidy(e))
    ns["_exit_code"] = code
def notebook(src, ns):
    # %%writefile NAME saves the cell as a file; the lines with ! become calls of shell()
    first, _, rest = src.partition("\n"); w = first.split()
    if w[:1] == ["%%writefile"] and len(w) == 2:
        print(("Overwriting " if os.path.exists(w[1]) else "Writing ") + w[1])
        with open(w[1], "w", encoding="utf-8") as f: f.write(rest.rstrip("\n") + "\n")
        return ""
    ns["_shell"] = lambda line: shell(line, ns)
    return re.sub(r"^!(.*)$", lambda m: f"_shell({m[1]!r})", src, flags=re.M)
def play(src, ns, name, last=True):
    MINE.add(name); linecache.cache[name] = (len(src), None, src.splitlines(True), name)
    out, err = Out(), ""
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        try:
            if re.search(r"^(%%writefile |!)", src, re.M): src = notebook(src, ns)
            tree = ast.parse(src, name); end = tree.body.pop() if last and not src.rstrip().endswith(";") and tree.body and isinstance(tree.body[-1], ast.Expr) else None
            exec(compile(tree, name, "exec"), ns)
            if end is not None:
                v = eval(compile(ast.Expression(end.value), name, "eval"), ns)
                if v is not None: print(repr(v))
        except SystemExit as e: print(e.code) if isinstance(e.code, str) else None  # sys.exit(main()) is the right end of a program, not an error
        except BaseException as e: err = tidy(e)
    return out.getvalue(), err
def folder():
    # each run begins in the same clean folder, so a file from the last run can't help or harm
    os.chdir("/"); shutil.rmtree("/work", ignore_errors=True); os.makedirs("/work"); os.chdir("/work"); forget(); logging.getLogger().handlers[:] = []
    if "/work" not in sys.path: sys.path.insert(0, "/work")
def charts(keep=True):
    # the pictures that the code has drawn with matplotlib; the ones of earlier blocks are thrown away
    plt = sys.modules.get("matplotlib.pyplot"); got = []
    for n in plt.get_fignums() if plt else []:
        if keep: b = io.BytesIO(); plt.figure(n).savefig(b, format="png", dpi=130, bbox_inches="tight"); got.append(base64.b64encode(b.getvalue()).decode())
        plt.close(n)
    return got[:4]
def cells(blocks, upto, setup=""):
    folder(); exec(setup, {}); ns = {"__name__": "__main__"}
    for k, b in enumerate(blocks[:upto + 1]): charts(False); out, err = play(b, ns, f"block {k + 1}")
    return json.dumps({"log": out, "error": err, "charts": charts()})
def lab(code, check, setup=""):
    charts(False); folder(); exec(setup, {}); ns = {"__name__": "__main__"}; out, err = play(code, ns, "your code"); pics = charts(); tests = []
    def test(name): return lambda f: tests.append((name, f)) or f
    def ok(c, m="This isn't true yet."):
        if not c: raise AssertionError(m)
    def equal(a, b, m=""):
        if type(a) is bool or type(b) is bool: same = a is b
        else: same = a == b
        if not same: raise AssertionError((m + " " if m else "") + f"Expected {b!r}, but got {a!r}.")
    done = []
    if not err:
        ns.update(test=test, ok=ok, equal=equal, printed=out, source=code)
        _, err = play(check, ns, "the check", False)
        for name, f in tests:
            why = ""
            try:
                with contextlib.redirect_stdout(Out()): f()
            except AssertionError as e: why = str(e) or "This isn't true yet."
            except BaseException as e: why = f"{type(e).__name__}: {e}"
            done.append({"name": name, "ok": not why, "why": why})
    return json.dumps({"log": out, "error": err, "tests": done, "charts": pics})
`;
let pyodide = null;
async function runPython({ code, check, setup, cells, upto }, tell) {
  if (!pyodide) { tell("Starting Python in your browser. The first time takes a few seconds…"); pyodide = (await import(PYO + "pyodide.mjs")).loadPyodide({ indexURL: PYO }).then((p) => { p.runPython(PY); return p; }); }
  const py = await pyodide.catch((e) => { pyodide = null; throw e; }), all = (setup || "") + "\n" + (cells ? cells.slice(0, upto + 1).join("\n") : code)
    // pandas needs pyarrow for Parquet files, and it looks for it only once, when it starts. So it's there from the first block of such a page
    + (/parquet/.test((cells || [code]).join("\n")) ? "\nimport pyarrow" : "");
  // the notebook's own lines (%%writefile, !python) aren't Python, so they're left out here
  if (/^(\s*(import|from)\s|!pytest\b)/m.test(all)) { tell("Fetching what your code imports…"); await py.loadPackagesFromImports(all.replace(/^!pytest\b.*$/gm, "import pytest").replace(/^(%%|!).*$/gm, "")).catch(() => {}); }
  tell("Running your Python…", true);
  const fn = py.globals.get(cells ? "cells" : "lab"), list = cells && py.toPy(cells), r = JSON.parse(cells ? fn(list, upto, setup || "") : fn(code, check, setup || ""));
  if (list) list.destroy(); fn.destroy();
  return { tests: r.tests || [], log: r.log ? r.log.replace(/\n$/, "").split("\n").slice(0, 400) : [], table: null, error: r.error, charts: r.charts || [] };
}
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

async function runLab(job, tell = () => {}) {
  if (job.kind === "python") return runPython(job, tell).catch((e) => ({ tests: [], log: [], table: null, error: `Python couldn't be started. ${e && e.message ? e.message : e}` }));
  const { kind, code, setup, check } = job;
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
if (typeof WorkerGlobalScope !== "undefined") self.onmessage = async (e) => self.postMessage(await runLab(e.data, (step, go) => self.postMessage({ step, go })));
