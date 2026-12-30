#!/usr/bin/env python3
"""Checks learning/labs/*.md and learning/mock/*.md and writes their index.json. Give ids to see only their problems."""
import glob, json, os, re, sys
os.chdir(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))         # the learning folder
js = open("js/data/courses.js", encoding="utf-8").read()
slugs = set(re.findall(r'\bmd: "([^"]+)"', js))
names = "Rajesh Sunita Vikram Meera Sandeep Anita Arjun Kavita Amit Anjali Vivek Karan Pooja Rohan Neha Manoj Ritu Suresh Kiran Sanjay Shweta Rahul Nisha Nikhil Mohan Divya Deepak Swati Ashok Seema Prakash Rekha Pankaj Kavya Simran Robert Sarah".split()
BAN = re.compile(r"3Pillar|\bTCW\b|Chevron|Sculptor|\bBain\b|Bupa|\bNHS\b|Unilever|\bVale\b|\bAIRE\b|\bBAA\b|pacEHR|[£]|(?<![\w{`'\"])\$\d\d")
TOPICS = ["Resilience", "System design", "Architecture", "Data", "Azure and .NET", "Operations", "Security", "AI", "Frontend", "Performance", "Domain", "Leadership"]
LEVELS = ["Easy", "Junior", "Medium", "Senior", "Hard", "Architect"]
want, bad, asked = set(sys.argv[1:]), [], []
def read(f):
    t = open(f, encoding="utf-8").read(); m = re.match(r"---\n(.*?)\n---\n", t, re.S)
    if not m: return {}, t
    return dict(re.findall(r"^(\w+):\s*(.*?)\s*$", m[1], re.M)), t[m.end():]
def words(s): return len(s.split())
def out(kind, make):
    rows = []
    for f in sorted(glob.glob(f"{kind}/*.md")):
        i = os.path.basename(f)[:-3]; meta, body = read(f); err = []
        for k in ["title", "topic", "level", "minutes", "read", "summary"]:
            if not meta.get(k): err.append(f"no {k}")
        r = [s.strip() for s in meta.get("read", "").split(",") if s.strip()]
        err += [f"unknown chapter {s}" for s in r if s not in slugs]
        b = BAN.search(re.sub(r"```.*?```", "", body, flags=re.S))
        if b: err.append(f"not allowed: {b[0]}")
        row = {"id": i, "title": meta.get("title"), "topic": meta.get("topic"), "level": meta.get("level"), "min": int(re.sub(r"\D", "", meta.get("minutes", "")) or 0), "read": r, "about": meta.get("summary")}
        make(meta, body, err, row); rows.append(row)
        if err and (not want or i in want): bad.append(f"{kind}/{i}: " + "; ".join(err))
    t = [r["title"] for r in rows]
    bad.extend(f"{kind}: title twice: {x}" for x in {x for x in t if t.count(x) > 1})
    rows.sort(key=lambda r: (TOPICS.index(r["topic"]) if r["topic"] in TOPICS else 99, LEVELS.index(r["level"]) if r["level"] in LEVELS else 9, r["title"] or ""))
    bad.extend(f"{kind}/{r['id']}: new topic {r['topic']}" for r in rows if r["topic"] not in TOPICS)
    json.dump(rows, open(f"{kind}/index.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    return len(rows)
def lab(meta, body, err, row):
    k = row["kind"] = meta.get("kind")
    if k not in ("js", "sql", "yaml", "python"): err.append("kind")
    if meta.get("level") not in ("Easy", "Medium", "Hard"): err.append("level")
    clean = re.sub(r"```.*?```", lambda m: re.sub(r"^#", " ", m[0], flags=re.M), body, flags=re.S)
    h = re.findall(r"^## (.+?)\s*$", clean, re.M)
    need = ["Story", "Your task"] + (["Setup"] if k == "sql" or (k == "python" and "Setup" in h) else []) + ["Starter", "Check", "Hint 1", "Hint 2", "Hint 3", "Solution", "Why it works", "Try next"]
    if h != need: err.append(f"headings are {h}")
    for s in re.split(r"^## ", clean, flags=re.M)[1:]:
        t = s.split("\n")[0].strip()
        if t in ("Setup", "Starter", "Check", "Solution") and len(re.findall(r"```", s)) != 2: err.append(f"{t} needs one code block")
        if t == "Check":
            n = len(re.findall(r"\btest\(", s)); row["checks"] = n
            if not 3 <= n <= 8: err.append(f"{n} tests")
def mock(meta, body, err, row):
    row["by"], row["role"] = meta.get("interviewer"), meta.get("role")
    if row["by"] not in names: err.append("interviewer not in NAMES.md")
    if meta.get("level") not in ("Junior", "Senior", "Architect"): err.append("level")
    qs = re.split(r"^## Q\d+ · ", body, flags=re.M); row["n"] = len(qs) - 1
    if len(qs) != 6: err.append(f"{len(qs)-1} questions")
    if not re.search(r"^## Intro\s*\n\s*\S", body, re.M): err.append("no intro")
    if len(re.findall(r"^- ", body.split("## Tips")[-1], re.M)) < 3 or "## Tips" not in body: err.append("tips")
    for n, q in enumerate(qs[1:], 1):
        if not re.search(r"^seconds: (60|90|120|150|180)$", q, re.M): err.append(f"Q{n} seconds")
        p = dict((a.strip(), b) for a, b in re.findall(r"^### (.+?)\n(.*?)(?=^### |^## |\Z)", q, re.S | re.M))
        many = p.pop("Many people say", None)
        if many and not 18 <= words(many) <= 75: err.append(f"Q{n} many people say: {words(many)} words")
        title = q.split("\n")[0].strip(); asked.append((row["id"], n, title))
        if words(title) > 55: err.append(f"Q{n} question has {words(title)} words")
        if list(p) != ["Points", "Good answer", "Follow-up", "Follow-up answer"]: err.append(f"Q{n} parts {list(p)}"); continue
        c = len(re.findall(r"^- ", p["Points"], re.M))
        if not 4 <= c <= 6: err.append(f"Q{n} {c} points")
        w = words(p["Good answer"])
        if not 80 <= w <= 200: err.append(f"Q{n} answer {w} words")
a, b = out("labs", lab), out("mock", mock)
# The same question twice? Compares the words that carry the meaning
small = set("a an the and or but of to in on for with is are was were do does did you your we our they it its this that these those how what why when which who can could would should have has had be been not no one two at by from as if so i me my us tell say says explain between".split())
bag = [(i, n, t, {w for w in re.findall(r"[a-z]{3,}", t.lower()) if w not in small}) for i, n, t in asked]
for x in range(len(bag)):
    for y in range(x + 1, len(bag)):
        i, n, t, s = bag[x]; j, m, u, r = bag[y]
        if s and r and len(s & r) / len(s | r) > 0.5 and (not want or {i, j} & want): bad.append(f"mock: nearly the same question: {i} Q{n} and {j} Q{m}: {t[:70]}")
print("\n".join(bad)); print(f"{a} labs, {b} interviews, {len(asked)} questions, {len(bad)} problems")
sys.exit(bool(bad))
