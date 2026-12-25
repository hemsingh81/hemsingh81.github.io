#!/usr/bin/env python3
"""build-pictures.py: finds, for every question of a mock interview and every lab, the drawing of a chapter that shows the same idea.
Writes mock/pictures.json {id: {"2": [chapter, number of the drawing]}} and labs/pictures.json {id: [chapter, number]}. js/app/see-it.js shows it as a moving picture.
Only drawings of systems (they become 3D) and only a clear fit; a question without a good one gets none.   build-pictures.py [sample N]"""
import json, re, glob, os, math, collections, sys, random
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
STOP = set("the and for with that this from have has had are was were you your they their them then than when what which who how why not one two can could should would will more most each into over after before same also only some very need needs make makes takes take use used uses using want people first last next new old good bad right wrong time work works call calls called app data system service services server user users team teams because there where about every does don doesn just like many much must other another between same say says ask asks get gets give gives goes keep keeps out all any both few how its let may off our per see set too via way yes".split())
stem = lambda w: re.sub(r"(ies)$", "y", re.sub(r"(?<=[a-z]{3})(ing|ed|es|s)$", "", w))
words = lambda t: [stem(w) for w in re.findall(r"[a-z][a-z0-9+#]{2,}", t.lower()) if w not in STOP]
K = re.compile(r"\b(user|customer|client|browser|phone|web|spa|gateway|proxy|balancer|waf|firewall|cdn|front door|dns|cache|redis|queue|topic|event|kafka|bus|broker|function|lambda|db|database|sql|cosmos|postgres|table|replica|primary|index|shard|partition|store|storage|blob|bucket|file|lake|llm|model|agent|embedding|vault|entra|identity|auth|token|monitor|dashboard|log|metric|trace|alert|service|api|worker|server|vm|pod|node|container|app|consumer|producer|publisher|subscriber|job|pipeline|cluster|sidecar|module|engine|handler|relay|outbox|search|vector|bank|payment|crm|erp)s?\b", re.I)
D = []
for f in sorted(glob.glob("notes/*.md")):
    slug = os.path.basename(f)[:-3]
    if re.match(r"(cv|daily|work|rfp|radar)-", slug): continue
    t = open(f).read(); n = -1
    for m in re.finditer(r"^```mermaid[^\n]*\n(.*?)^```", t, re.S | re.M):
        n += 1; src = m[1]; kind = (src.split() or [""])[0]
        if kind not in ("flowchart", "graph", "sequenceDiagram"): continue
        if kind == "sequenceDiagram":
            P = {a: (b or a) for _, a, b in re.findall(r"^\s*(participant|actor)\s+(\S+)(?:\s+as\s+(.*))?$", src, re.M)}; names = list(P.values()); ch = 0
        else:
            N = {}
            for a, o, l in re.findall(r"(?<![\w-])([A-Za-z_]\w*)\s*(\[\(|\(\[|\[\[|\(\(|\[|\(|\{)\s*\"?(.*?)\"?\s*(?:\)\]|\]\)|\]\]|\)\)|\]|\)|\})", src):
                if a not in ("subgraph", "classDef", "style", "class"): N.setdefault(a, (l, o))
            names = [l for l, o in N.values()]; ch = sum(o == "{" for l, o in N.values())
        k = sum(bool(K.search(x)) for x in names)
        if not (3 <= len(names) <= 12) or ch > 1 or k / len(names) < .75: continue
        before = t[:m.start()]; h = re.findall(r"^#{2,3} (.*)$", before, re.M); near = before[-900:] + " " + t[m.end():m.end() + 500]
        D.append((slug, n, h[-1] if h else "", collections.Counter(words(" ".join(re.sub(r"<br\s*/?>", " ", x) for x in names)) * 2 + words(re.sub(r"<[^>]+>", " ", src)) + words(h[-1] if h else "") * 4 + words(near))))
df = collections.Counter(w for d in D for w in d[3]); idf = lambda w: math.log((len(D) + 1) / (df[w] + 1)) if w in df else 0
def vec(c): v = {w: (1 + math.log(n)) * idf(w) for w, n in c.items()}; L = math.sqrt(sum(x * x for x in v.values())) or 1; return {w: x / L for w, x in v.items()}
V = [vec(d[3]) for d in D]; inv = collections.defaultdict(list)
for i, v in enumerate(V):
    for w, x in v.items(): inv[w].append((i, x))
def best(title, body, read, floor):
    q = vec(collections.Counter(words(title) * 3 + words(body))); s = collections.Counter()
    for w, x in q.items():
        for i, y in inv.get(w, ()): s[i] += x * y
    s = sorted(((x * (1.35 if D[i][0] in read else 1), i) for i, x in s.items()), reverse=True)[:1]
    return (s[0][0], D[s[0][1]]) if s and s[0][0] >= floor else None
def text(f):
    t = open(f).read(); m = re.match(r"---\n(.*?)\n---\n", t, re.S); return dict(re.findall(r"^(\w+): (.*)$", m[1], re.M)), t[m.end():]
FLOOR = .23; mock, labs, show = {}, {}, []; nq = 0
for f in sorted(glob.glob("mock/*.md")):
    meta, t = text(f); id = os.path.basename(f)[:-3]; read = re.split(r",\s*", meta.get("read", "")); used = set()
    for m in re.finditer(r"^## Q(\d+) · (.*?)\n(.*?)(?=^## |\Z)", t, re.S | re.M):
        nq += 1; body = re.sub(r"### (Many people say|Follow-up).*", "", m[3], flags=re.S); b = best(m[2], body, read, FLOOR)
        if b and (b[1][0], b[1][1]) not in used: used.add((b[1][0], b[1][1])); mock.setdefault(id, {})[m[1]] = [b[1][0], b[1][1]]; show.append((b[0], m[2], b[1]))
for f in sorted(glob.glob("labs/*.md")):
    meta, t = text(f); id = os.path.basename(f)[:-3]; b = best(meta["title"] + " " + meta["summary"], t.split("## Starter")[0], re.split(r",\s*", meta.get("read", "")), FLOOR)
    if b: labs[id] = [b[1][0], b[1][1]]; show.append((b[0], "LAB " + meta["title"], b[1]))
if "sample" in sys.argv:
    random.seed(4); show.sort(key=lambda x: x[0]); n = int(sys.argv[-1])
    for i in range(n): s, q, d = show[i * len(show) // n]; print(f"{s:.2f} | {q[:150]} | {d[0]} · {d[2]}")
for p, x in (("mock", mock), ("labs", labs)): json.dump(x, open(f"{p}/pictures.json", "w"), separators=(",", ":"))
print(len(D), "drawings;", sum(map(len, mock.values())), "of", nq, "questions and", len(labs), "of 115 labs have a picture")
