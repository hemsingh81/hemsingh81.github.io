#!/usr/bin/env python3
"""Write learning/explain/teach/<page>.json: which section teaches each interview question ("Learn this first" under the question,
"Questions you can answer now" at the end of a chapter; shown by js/app/learn-first.js).

  .claude/meaning-venv/bin/pip install torch transformers numpy          (once, about 500 MB)
  .claude/meaning-venv/bin/python learning/tools/build-teach.py          new questions, and questions whose section is gone
  ... build-teach.py --all                                               every question again (about 5 minutes)
  python3 learning/tools/build-teach.py                                  only the chosen sections of tools/teach-hints.json, no model needed
  ... build-teach.py --hints FILE                                        { "page|heading": true (its best section is good), "words of the topic", ["page", "heading"] or false (none) }

Needed after new questions, new chapters or changed headings; tools/check-paths.py names broken links. A question with no good section
keeps an empty list and is printed: write the section first (skill subject-gaps), then run this again.
Models: all-MiniLM-L6-v2 finds 24 sections, ms-marco-MiniLM-L-6-v2 reads question and section together (both Apache-2.0, on this computer)."""
import glob, json, os, re, subprocess, sys
from collections import defaultdict
L = os.path.dirname(os.path.dirname(os.path.abspath(__file__))) + "/"; N = L + "notes/"; OUT = L + "explain/teach/"
ASK = re.compile(r"-interview(?!-framework)|^(sa|perf)-m|why-scenarios|(atl|lock)-scenarios"); NOT = re.compile(r"-interview|^(sa|perf)-|why-scenarios|(atl|lock)-scenarios|^cv|TEMPLATE|-cases$|why-half|why-short")
QH = re.compile(r"^### ((?:Q\d+\.|\d+\.|\d+ ·|(?:Drill|Scenario|Design|Round) \d+ ·) .+)$", re.M)
SKIP = {"sources", "learning objectives", "check your knowledge", "next steps", "key takeaways", "words you need", "in short"}
key = lambda s: re.sub(r"^-|-$", "", re.sub(r"[^a-z0-9]+", "-", re.sub(r"<[^>]+>", "", re.sub(r"[`*]", "", s).lower())))
cl = lambda s: re.sub(r"\s+", " ", re.sub(r"\[([^\]]*)\]\([^)]*\)", r"\1", re.sub(r"[`*>|#]|<[^>]+>", " ", s))).strip()
cut = lambda s, n: s if len(s) <= n else s[:n].rsplit(" ", 1)[0].rstrip(",;:.") + " …"
js = "const s=require('fs').readFileSync(process.argv[1],'utf8').replace(/^import .*$/gm,'').replace(/export const/g,'var');eval(s);console.log(JSON.stringify([PATHS.filter(p=>p.kind=='subject').map(p=>p.steps),PATHS.filter(p=>p.kind=='subject').map(p=>p.id),TRACKS.flatMap(t=>t.topics.filter(x=>x.md).map(x=>[x.md,x.title]))]))"
paths, ids, notes = json.loads(subprocess.run(["node", "-e", js, L + "js/data/courses.js"], capture_output=True, text=True, check=True).stdout); title = dict(notes)

def sections():
    for p in title:
        if NOT.search(p) or not os.path.exists(N + p + ".md"): continue
        s = re.sub(r"\A---[\s\S]*?\n---\n", "", re.sub(r"^```mermaid[\s\S]*?^```", "", open(N + p + ".md").read(), flags=re.M)); parts = re.split(r"^(#{2,3} .+)$", s, flags=re.M)
        for h, b in zip(parts[1::2], parts[2::2]):
            h = cl(re.sub(r"^#+ ", "", h)); w = cl(b).split()
            if h.lower() in SKIP: continue
            for k in range(0, max(1, len(w)), 150):
                if len(w) - k >= 12 or not k: yield p, h, " ".join(w[k:k + 180])
def idea(b):                                             # the heart of the answer
    m = re.search(r"\*\*The idea:\*\*(.+)", b); s = re.search(r"\*\*Short answer:\*\*([\s\S]{0,600})", b); a = (m[1] if m else "") + " " + (s[1] if s else "")
    if not a.strip(): m = re.search(r"Our pick[\s\S]*?</summary>([\s\S]{0,600})", b); a = m[1] if m else b[:600]
    return " ".join(cl(a).split()[:90])
def questions():
    for p in title:
        if not ASK.search(p): continue
        s = open(N + p + ".md").read(); near = {x for st in paths if p in st for x in st[:st.index(p)]}
        for m in QH.finditer(s): yield dict(p=p, id="h-" + key(m[1]), h=m[1], q=cl(re.sub(r"^(Q?\d+\.|\d+ ·|\w+ \d+ ·) ", "", m[1])), i=idea(re.split(r"\n### |\n## ", s[m.end():m.end() + 6000])[0]), near=near)
    for f in sorted(glob.glob(L + "mock/*.md")):
        s = open(f).read(); near = set(re.split(r",\s*", (re.search(r"^read: (.+)$", s, re.M) or ["", ""])[1]))
        for n, m in enumerate(re.finditer(r"^## (Q\d+ · .+)$", s, re.M)):
            pts = re.search(r"### Points\s*([\s\S]*?)\n### ", s[m.end():m.end() + 6000]); yield dict(p=os.path.basename(f)[:-3], id=str(n + 1), h=m[1], q=cl(re.sub(r"^Q\d+ · ", "", m[1])), i=" ".join(cl(pts[1]).split()[:90]) if pts else "", near=near)

VAGUE = re.compile(r"(?i)^(rules of thumb|formulas|numbers|summary|check your understanding|say it in an interview|interview corner|non-functional|under the hood|the verdict|find the cause)$")      # says little as a link
CHOICE = L + "tools/teach-hints.json"                    # sections chosen by a reader (skill subject-gaps, MATCH.md): "page|heading of the question": [[page, heading], ...]
def main():
    os.makedirs(OUT, exist_ok=True); C = list(sections()); Q = list(questions()); real = {(p, "h-" + key(h)) for p, h, _ in C}
    hints = json.load(open(CHOICE)) if os.path.exists(CHOICE) else {}; old = {}
    if "--hints" in sys.argv: hints.update(json.load(open(sys.argv[sys.argv.index("--hints") + 1])))
    if "--all" not in sys.argv:
        for f in glob.glob(OUT + "*.json"):
            for i, l in json.load(open(f)).get("q", {}).items():
                if l and all((p, h) in real for p, h, *_ in l): old[os.path.basename(f)[:-5], i] = l
    gone = []
    for x in Q:                                          # a chosen section wins over everything
        h = hints.get(f"{x['p']}|{x['h']}"); h = [h] if isinstance(h, list) and h and isinstance(h[0], str) else h
        if isinstance(h, list):
            l = [[p, "h-" + key(t), t, 30 - 10 * n] for n, (p, t) in enumerate(h) if (p, "h-" + key(t)) in real]
            if l: old[x["p"], x["id"]] = l
            else: old.pop((x["p"], x["id"]), None); gone.append(f"{x['p']} | {x['h'][:80]} -> {h}")
    if gone: print(len(gone), "chosen sections are gone (heading changed?), choose again:", *gone[:20], sep="\n  ")
    new = [x for x in Q if (x["p"], x["id"]) not in old]; print(len(Q), "questions,", len(new), "to do,", len(C), "pieces of teaching")
    if new:
        try: import numpy as np, torch; from transformers import AutoModel, AutoModelForSequenceClassification, AutoTokenizer
        except ImportError: print("torch and transformers are missing: these questions stay without a link (or choose with .claude/skills/subject-gaps/match.py)"); old.update({(x["p"], x["id"]): [] for x in new}); new = []
    if new:
        dev = "mps" if torch.backends.mps.is_available() else "cpu"; n = "sentence-transformers/all-MiniLM-L6-v2"; tk = AutoTokenizer.from_pretrained(n); mo = AutoModel.from_pretrained(n).to(dev).eval()
        def enc(T):
            o = np.zeros((len(T), 384), np.float32); by = sorted(range(len(T)), key=lambda i: len(T[i]))
            for k in range(0, len(T), 64):
                l = by[k:k + 64]; e = tk([T[i] for i in l], padding=True, truncation=True, max_length=256, return_tensors="pt").to(dev)
                with torch.no_grad(): h = mo(**e).last_hidden_state
                m = e["attention_mask"][..., None]; o[l] = torch.nn.functional.normalize((h * m).sum(1) / m.sum(1), dim=1).cpu().numpy()
            return o
        EC = enc([f"{title[p]}: {h}. {t}" for p, h, t in C]); hint = lambda x: hints.get(f"{x['p']}|{x['h']}")
        topic = lambda x: hint(x) if isinstance(hint(x), str) else None
        EQ = enc([topic(x) or x["q"] for x in new]) + enc([topic(x) or x["i"] or x["q"] for x in new]); EQ /= np.linalg.norm(EQ, axis=1, keepdims=True)
        ce = "cross-encoder/ms-marco-MiniLM-L-6-v2"; ct = AutoTokenizer.from_pretrained(ce); cm = AutoModelForSequenceClassification.from_pretrained(ce).to(dev).eval(); none, weak = [], []
        for j, x in enumerate(new):
            sim = np.nan_to_num(EC @ EQ[j]); c = np.argsort(-sim)[:24]; qt = topic(x) or x["q"] + " " + " ".join(x["i"].split()[:30])
            e = ct([qt] * len(c), [f"{C[i][1]}. {C[i][2]}" for i in c], padding=True, truncation="only_second", max_length=256, return_tensors="pt").to(dev)
            with torch.no_grad(): z = cm(**e).logits[:, 0].cpu().numpy()
            best = {}
            for i, s in zip(c, z):
                r = s / 10 + sim[i] * 2 + (.15 if C[i][0] in x["near"] else 0); k = C[i][:2]
                if k not in best or r > best[k][0]: best[k] = (r, s, sim[i])
            r = sorted(best.items(), key=lambda a: -a[1][0]); good = lambda v: (v[1] > 1.5 and v[2] > .52) or (v[1] > -.5 and v[2] > .64); links = []
            if hint(x) is False: r = r[:1]; good = lambda v: False
            for k, v in r:
                if not links and (good(v) or (hint(x) is True and v[2] > .42) or (topic(x) and v[1] > 1)): links.append((k, v))
                elif links and good(v) and v[0] > links[0][1][0] - .25 and k[0] != links[0][0][0]: links.append((k, v)); break
                elif not links and hint(x) in (None, False): break
            old[x["p"], x["id"]] = [[k[0], "h-" + key(k[1]), k[1], round(float(v[0]) * 10)] for k, v in links if good(v)]      # the last number: how sure. Links only by a hint were often wrong: they go to TEACH_WEAK, not on the page
            if links and not good(links[0][1]): weak.append(f"{x['p']}|{x['h']}\t{x['q']} ({x['i'][:260]})\t{links[0][0][0]} / {links[0][0][1]}\t{next(t for p, h, t in C if (p, h) == links[0][0])[:300]}")
            if not links: none.append(f"{x['p']} | {x['h'][:90]} | nearest: {r[0][0][0]} / {r[0][0][1][:60]} {r[0][1][1]:.1f} {r[0][1][2]:.2f}")
        print(len(none), "questions without a good section"); open(os.environ.get("TEACH_NONE", os.devnull), "w").write("\n".join(none)); open(os.environ.get("TEACH_WEAK", os.devnull), "w").write("\n".join(weak)); print(len(weak), "links only by a hint"); print("\n".join(none[:12]))
    pages = defaultdict(lambda: {"q": {}, "a": []})
    for x in Q:
        l = old[x["p"], x["id"]]; l = [a for a in l if not VAGUE.match(a[2])] or l[:1]; pages[x["p"]]["q"][x["id"]] = l; mock = os.path.exists(L + f"mock/{x['p']}.md")
        if l and l[0][3] >= 14: pages[l[0][0]]["a"].append([("mock/" if mock else "") + x["p"], "" if mock else x["id"], cut(x["q"], 120), l[0][3]])
    for f in glob.glob(OUT + "*.json"):
        if os.path.basename(f)[:-5] not in pages: os.remove(f)
    for p, d in pages.items():
        # up to 12 for a chapter, from as many different pages as possible
        turn = defaultdict(list); [turn[a[0]].append(a[:3]) for a in sorted(d["a"], key=lambda a: -a[3])]; pick = []
        while any(turn.values()) and len(pick) < 12: pick += [t.pop(0) for t in turn.values() if t]
        d = {k: v for k, v in (("q", d["q"]), ("a", pick[:12])) if v}
        json.dump(d, open(OUT + p + ".json", "w"), ensure_ascii=False, separators=(",", ":"))
    # Short stops: a question whose teaching section stands in no earlier chapter of its path. The path page shows only that section, before the question page
    size = defaultdict(int); [size.__setitem__((p, h), size[p, h] + min(150, len(t.split()))) for p, h, t in sections()]; stops = {}
    for pid, st in zip(ids, paths):
        seen = set()
        for i, s in enumerate(st):
            for l in pages[s]["q"].values() if s in pages and ASK.search(s) else []:
                if not l or any(a[0] in st[:i] or tuple(a[:2]) in seen for a in l): continue
                seen.add(tuple(l[0][:2])); stops.setdefault(pid, {}).setdefault(s, []).append(l[0][:3] + [max(1, round(size[l[0][0], l[0][2]] / 170))])
    json.dump(stops, open(OUT + "paths.json", "w"), ensure_ascii=False, separators=(",", ":")); print({p: sum(map(len, d.values())) for p, d in stops.items()}, "short stops")
    print(sum(bool(old[x["p"], x["id"]]) for x in Q), "of", len(Q), "questions have a section that teaches them;", len(pages), "files")
if __name__ == "__main__": main()
