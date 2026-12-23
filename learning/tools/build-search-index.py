#!/usr/bin/env python3
"""Build learning/search-index.json, the Learning Lab's keyword search index.

Run it after adding or changing any note:  python3 learning/tools/build-search-index.py

For every h2/h3 section of every note listed in js/data/courses.js it stores the heading,
a short summary (the scenario line for interview questions, otherwise the first
paragraph) and the technical terms used in the section (HttpClient, TIME_WAIT,
AsSplitQuery, ...), so a search finds sections by what they talk about, not only
by their titles. The browser loads the file the first time someone searches.
"""
import json, os, re, sys

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))         # the learning folder
NOTES = os.path.join(HERE, "notes")
SKIP = {"sources", "how each answer is built", "learning objectives", "check your knowledge", "next steps"}
TERM = re.compile(
    r"\b[A-Za-z][A-Za-z0-9]*(?:[._][A-Za-z0-9]+)+\b"      # dotted or snake: System.Text.Json, TIME_WAIT
    r"|\b[a-z]+[A-Z][A-Za-z0-9]*\b"                        # camelCase: refreshInterval
    r"|\b[A-Z][a-z0-9]+[A-Z][A-Za-z0-9]*\b"                # PascalCase: HttpClient
    r"|\b[A-Z]{2,}[A-Za-z0-9]*\b"                          # acronyms: RCSI, AKS, DNS
)

VAR = re.compile(r"^[a-z][a-z0-9]{0,11}\.[A-Z]")  # code variables: builder.Services, c.BaseAddress


def inline(s):
    """Markdown inline → the text the browser shows."""
    s = re.sub(r"`([^`]*)`", r"\1", s)
    s = re.sub(r"!?\[([^\]]*)\]\([^)]*\)", r"\1", s)
    s = re.sub(r"<[^>]+>", "", s)
    s = re.sub(r"\*\*|__|(?<![\w*])\*(?!\s)|(?<!\s)\*(?![\w*])", "", s)
    return re.sub(r"\s+", " ", s).strip()


def clip(s, n=200):
    return s if len(s) <= n else s[: s.rfind(" ", 0, n)].rstrip(",;:") + "…"


def summary(body):
    m = re.search(r"^> \*\*Scenario\.\*\*\s*(.+)$", body, re.M)
    if m:
        return inline(m.group(1))
    for para in re.split(r"\n\s*\n", body):
        p = para.strip()
        if not p or p.startswith(("```", "|", "#", "<")):
            continue
        p = re.sub(r"^\s*(?:[-*+]|\d+\.|>)\s*", "", p, flags=re.M)
        return inline(p)
    return ""


def main():
    js = open(os.path.join(HERE, "js", "data", "courses.js"), encoding="utf-8").read()
    slugs = list(dict.fromkeys(re.findall(r'md:\s*"([a-z0-9-]+)"', js)))
    pages, secs = [], []
    for slug in slugs:
        path = os.path.join(NOTES, slug + ".md")
        if not os.path.exists(path):
            print("missing note:", slug, file=sys.stderr)
            continue
        src = open(path, encoding="utf-8").read()
        src = re.sub(r"\A---\r?\n.*?\r?\n---\r?\n?", "", src, flags=re.S)
        src = re.sub(r"```mermaid.*?```", "", src, flags=re.S)
        src = re.sub(r"^> \[!\w+\][ \t]*\n", "", src, flags=re.M)
        pi = len(pages)
        pages.append(slug)
        # Split on h2/h3 lines that are not inside code fences
        parts, fence, cur = [], False, ["", []]
        for line in src.split("\n"):
            if line.startswith("```"):
                fence = not fence
            m = None if fence else re.match(r"^(#{2,3}) (.+)$", line)
            if m:
                parts.append(cur)
                cur = [m.group(0), []]
            else:
                cur[1].append(line)
        parts.append(cur)
        for head, lines in parts[1:]:
            lvl = len(head.split(" ", 1)[0])
            text = inline(head.split(" ", 1)[1])
            if text.lower() in SKIP:
                continue
            body = "\n".join(lines)
            summ = clip(summary(body))
            plain = re.sub(r"```\w*", " ", body)
            seen = (text + " " + summ).lower()
            terms = sorted({t for t in TERM.findall(plain)
                            if t.lower() not in seen and not VAR.match(t)})
            secs.append([pi, lvl, text, summ, " ".join(terms)])
    out = os.path.join(HERE, "search-index.json")
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"p": pages, "s": secs}, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{len(pages)} notes, {len(secs)} sections → {os.path.relpath(out)} ({os.path.getsize(out) // 1024} KB)")


if __name__ == "__main__":
    main()
