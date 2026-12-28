#!/usr/bin/env python3
"""Cuts every chapter into lessons of 10 to 15 minutes, like a video course, and writes learning/lessons/<page>.json.

Run it after adding or changing a note or its spoken explanations:
    python3 learning/tools/build-lessons.py            all chapters
    python3 learning/tools/build-lessons.py win-radar  show the lessons of one chapter, write nothing

A lesson starts at a heading, never in the middle of a topic, so nothing is lost: the lessons together are the whole
chapter. The minutes are for listening with all explanations, code and keywords. Of all ways to cut a chapter it takes the one where the
lessons are closest to 12 minutes and start at the biggest headings.

<page>.json: [[start, title, minutes to listen, minutes to read], ...]
  start: "<id of the heading>" or "<id>~2" for the second heading with that id, "" for the top of the page.
  H4 headings have no id on the page, they are "<id of the h2 or h3 above>/<n>": the n-th h4 below it.
index.json: { page: [number of lessons, minutes to listen] }"""
import json, os, re, sys
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))         # the learning folder
CHARS, WPM = 14.7, 190                    # characters a second of the voice (with its pauses), words a minute of a reader
LOW, GOAL, HIGH = 10, 12, 15              # minutes in a lesson
DULL = re.compile(r"^(learning objectives|in short|words you need|check your|check yourself|summary|sources|references|key takeaways|next steps|where to go next|what next|learning path|previously on|on this page|related|how to use|further reading)", re.I)
QUIET = re.compile(r"^(learning objectives|check yourself|check your (understanding|knowledge)|key takeaways|sources|references|next steps)$", re.I)
END = re.compile(r"^(sources|references|next steps|where to go next|what next|further reading)", re.I)
FENCE = re.compile(r"^ {0,3}(```+|~~~+)\s*([\w-]*)")
def fnv(t):                               # the name of a block of code in explain/code/<page>.json, as in js/app/code-walk.js
    h = 0x811c9dc5
    for c in re.sub(r"\s+", "", t).encode("utf-16-le")[::2]: h = ((h ^ c) * 0x01000193) & 0xffffffff
    return f"{h:08x}"
kebab = lambda s: re.sub(r"^-|-$", "", re.sub(r"[^a-z0-9]+", "-", s.lower()))
def plain(t):
    t = re.sub(r"`[^`]*`", lambda c: re.sub(r"[<>]", " ", c[0]), t)
    t = re.sub(r"!?\[([^\]]*)\]\([^)]*\)", r"\1", t); t = re.sub(r"<[^>]+>", "", t)
    return re.sub(r"\s+", " ", re.sub(r"(\*\*|__|`|(?<!\w)[*_]|[*_](?!\w))", "", t)).replace("\\", "").strip()
spoken = lambda t: len(t) + 4 * len(re.findall(r"\d", t))       # a number takes longer to say than to write

def load(name):
    f = os.path.join(HERE, "explain", name)
    return json.load(open(f, encoding="utf-8")) if os.path.exists(f) else {}

WORDS = {}
def finder(track):
    """The keywords that the voice explains once in every lesson (js/voice/keywords.js): the pattern, name → minutes"""
    if track not in WORDS:
        D = {**load("keywords/common.json"), **load("keywords/" + track + ".json")}; F = []
        names = sorted(((n.strip(), k) for k in D for n in k.split("|") if n.strip()), key=lambda x: -len(x[0]))
        for big in (True, False):
            N = [n for n, _ in names if bool(re.search("[A-Z]", n)) == big]
            if N: F.append(re.compile(r"(?<![\w-])(" + "|".join(map(re.escape, N)) + r")(?:e?s)?(?![\w-])", 0 if big else re.I))
        WORDS[track] = F, dict(names), {k: (spoken(t) + 20) / CHARS / 60 for k, t in D.items()}
    return WORDS[track]

def blocks(slug):
    """The page as pieces, each from one heading to the next: dict(lv, id, name, say, read)"""
    s = open(os.path.join(HERE, "notes", slug + ".md"), encoding="utf-8").read()
    m = re.match(r"^---[\s\S]*?\n---\n", s); s = s[m.end() if m else 0:]
    why, talk = load(slug + ".json"), load(slug + ".blocks.json")
    extra = {}                                                      # heading key → characters of its spoken texts
    for k, v in why.items():
        if k.startswith("tone:") or k == "recap:page": continue
        key = re.sub(r"^(pre|chat):", "", k); extra[key] = extra.get(key, 0) + spoken(re.sub(r"^[SET]: ", "", v, flags=re.M))
    for k, t in talk.items():
        key = k.split(":")[1]; extra[key] = extra.get(key, 0) + spoken(t["b"] + t["a"] + "".join((t.get("s") or {}).values()))
    code = {k: spoken(" ".join([c["i"], *(x[2] for x in c["s"]), c.get("r") or "", *(c.get("q") or [])])) for k, c in load("code/" + slug + ".json").items()}
    out = [dict(lv=1, id="", name="", say=0, text=[], read=0)]; seen, above, n4 = {}, "", 0; fence = ""; body = []
    for l in s.split("\n"):
        b = out[-1]; f = FENCE.match(l)
        if fence:
            if l.strip().startswith(fence) and not l.strip().strip(fence[0]): fence = ""; b["say"] += code.get(fnv("".join(body)), 0)
            else: b["read"] += len(l.split()) * 0.5; body.append(l)
            continue
        if f: fence = f[1]; body = []; b["say"] += 100; continue    # code and diagrams: one sentence and time to look, then the explanation of the code
        h = re.match(r"^(#{1,4}) (.+?)\s*#*$", l)
        if h and len(h[1]) > 1:
            t = plain(h[2]); lv = len(h[1])
            if lv < 4:
                k = kebab(t) or "section"; seen[k] = seen.get(k, 0) + 1; above = k + (f"~{seen[k]}" if seen[k] > 1 else ""); n4 = 0
                out.append(dict(lv=lv, id="h-" + above, name=t, say=spoken(t) + 20 + extra.get(above, 0), text=[], read=len(t.split())))
            else: n4 += 1; out.append(dict(lv=4, id=f"h-{above}/{n4}", name=t, say=spoken(t) + 10, text=[], read=len(t.split())))
            continue
        t = plain(re.sub(r"^\s*(>\s*)?([-*+]|\d+[.)])?\s*", "", l)).replace("|", " ")
        if re.match(r"^[\s:-]*$", t): continue
        b["text"].append(t); b["say"] += spoken(t) + 8; b["read"] += len(t.split())
    out[0]["say"] += extra.get("top", 0) + 300                       # hello, and what the chapter is about
    out[-1]["say"] += spoken(why.get("recap:page", ""))
    F, key, mins = finder(slug.split("-")[0])
    for b in out:
        b["min"] = b["say"] / CHARS / 60; t = "\n".join(b.pop("text")); quiet = QUIET.match(b["name"])
        b["kw"] = {} if quiet else {k: mins[k] for f in F for m in f.finditer(t) if (k := key.get(m[1]) or key.get(m[1].lower()))}
    return out

def cut(B):
    """Where the lessons start, as numbers of pieces"""
    n = len(B); INF = 1e9; best = [INF] * n + [0]; go = [n] * (n + 1)
    end = next((i for i in range(n) if B[i]["lv"] == 2 and END.match(B[i]["name"]) and all(x["lv"] > 2 or END.match(x["name"]) for x in B[i:])), n)
    def start(i):                                                    # the price of starting a lesson here
        if i == 0 or i == n: return 0
        b, p = B[i], B[i - 1]
        if i >= end: return INF
        if p["read"] < 30 and p["lv"] < b["lv"]: return INF          # a heading right under another one stays with it
        dull = 6 if DULL.match(b["name"]) else 0                     # "Summary" belongs to what it sums up
        return {2: 0, 3: 5, 4: 12}[b["lv"]] + dull
    def size(m):
        if m > HIGH: return 3 * (m - GOAL) + 4 * (m - HIGH) ** 2
        if m < LOW: return (GOAL - m) * 2 + (LOW - m) ** 2 * 0.9
        return abs(m - GOAL)
    for i in range(n - 1, -1, -1):
        m = 0; told = set()
        for j in range(i + 1, n + 1):
            m += B[j - 1]["min"] + sum(v for k, v in B[j - 1]["kw"].items() if k not in told); told |= B[j - 1]["kw"].keys()
            if j < n and start(j) >= INF: continue
            c = size(m) + (start(j) if j < n else 0) + best[j]
            if c < best[i]: best[i], go[i] = c, j
            if m > 60 and best[i] < INF: break
    out, i = [], 0
    while i < n: out.append((i, go[i])); i = go[i]
    return out

short = lambda t: re.sub(r"^(\d+(\.\d+)*[.)]?\s+(·\s*)?|(Step|Part) \d+\s*[:.·]\s*|Phase [A-Z]\s*[:.·]\s*)", "", t).rstrip(".:")
def title(B, i, j, k, n):
    P = [b for b in B[i:j] if b["name"]]
    qs = [int(m[1]) for b in P if (m := re.match(r"^(?:Q|Question )(\d+)\b", b["name"]))]
    if len(qs) > 1: return f"Questions {qs[0]} to {qs[-1]}"
    if qs: return short(next(b["name"] for b in P if re.match(r"^(Q|Question )\d", b["name"])))
    good = [b for b in P if not DULL.match(b["name"]) and b["lv"] < 4] or [b for b in P if not DULL.match(b["name"])] or P
    if not good: return "Start here"
    if i == 0 and all(DULL.match(b["name"]) for b in good): return "Before we start"
    top = min(b["lv"] for b in good)
    first = good[0]; big = [b for b in good if b["lv"] == top]
    names = [short(first["name"])] + [short(b["name"]) for b in sorted(big, key=lambda b: -b["min"]) if b is not first][:1]
    if len(names) > 1 and len(" ".join(names)) > 70: names = names[:1]
    t = " · ".join(dict.fromkeys(names))
    return t if len(t) <= 90 else t[:87].rsplit(" ", 1)[0] + "…"

def lessons(slug):
    B = blocks(slug); C = cut(B); out = []
    for k, (i, j) in enumerate(C):
        m = sum(b["min"] for b in B[i:j]) + sum({k: v for b in B[i:j] for k, v in b["kw"].items()}.values()); r = sum(b["read"] for b in B[i:j]) / WPM
        out.append([B[i]["id"], title(B, i, j, k, len(C)), max(1, round(m)), max(1, round(r))])
    seen = {}
    for x in out:                                                    # the same name twice: number them
        seen.setdefault(x[1], []).append(x)
    for t, xs in seen.items():
        if len(xs) > 1:
            for k, x in enumerate(xs): x[1] = f"{t} ({k + 1})"
    return out

if __name__ == "__main__":
    js = open(os.path.join(HERE, "js", "data", "courses.js"), encoding="utf-8").read()
    pages = [s for s in re.findall(r'\bmd: "([^"]+)"', js) if not s.startswith("cv-")]
    if len(sys.argv) > 1:
        for s in sys.argv[1:]:
            L = lessons(s); print(f"\n{s}: {len(L)} lessons, {sum(x[2] for x in L)} min to listen, {sum(x[3] for x in L)} to read")
            for k, x in enumerate(L): print(f"  {k + 1:>2}. {x[1]}  [{x[2]} min / {x[3]}]  {x[0]}")
        sys.exit()
    out = {s: lessons(s) for s in pages}
    for s, L in out.items():                                         # new keywords make a chapter longer: its lessons stay where its story scenes are
        f = os.path.join(HERE, "lessons", s + ".json"); at = {x["at"] for x in load("scenes/" + s + ".json").get("scenes", []) if not x.get("before")}
        if not at or at <= {x[0] for x in L} or not os.path.exists(f): continue
        old = json.load(open(f, encoding="utf-8")); starts = {x[0] for x in old}
        if at <= starts <= {b["id"] for b in blocks(s)}: out[s] = old; print("  kept for its scenes:", s)
    out = {s: L for s, L in out.items() if len(L) > 1}               # a page of one lesson stays as it is
    D = os.path.join(HERE, "lessons"); os.makedirs(D, exist_ok=True)
    def save(name, x): json.dump(x, open(os.path.join(D, name + ".json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    for f in os.listdir(D):
        if f[:-5] not in out and f != "index.json": os.remove(os.path.join(D, f))
    for s, L in out.items(): save(s, L)
    save("index", {s: [len(L), sum(x[2] for x in L)] for s, L in out.items()})
    M = [x[2] for L in out.values() for x in L]
    print(f"{len(out)} chapters, {len(M)} lessons; under 10 min: {sum(m < LOW for m in M)}, 10 to 15: {sum(LOW <= m <= HIGH for m in M)}, over 15: {sum(m > HIGH for m in M)}, longest {max(M)}")
    for s, L in out.items():
        for x in L:
            if x[2] > 20: print("  long:", s, x)
