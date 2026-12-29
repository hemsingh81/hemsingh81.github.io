#!/usr/bin/env python3
"""How the voice says the words in capital letters of a page: check-letters.py SLUG [SLUG ...], or without a name for the whole site.
   A real word among the spelled ones: put it into WORDS in js/voice/letters.js. An abbreviation among the words: take it out."""
import re, sys, collections
from pathlib import Path
L = Path(__file__).resolve().parents[1]; js = (L / "js/voice/letters.js").read_text(); WORDS = set(js.split("`")[1].split())
names = sys.argv[1:] or [f.stem for f in (L / "notes").glob("*.md")]; seen = collections.Counter()
for n in names:
    for f in [L / f"notes/{n}.md", L / f"explain/{n}.json", L / f"explain/{n}.blocks.json", L / f"explain/hi/{n}.json", L / f"films/{n}.js"]:
        if f.exists(): seen.update(m[1] for m in re.finditer(r"(?<![A-Za-z0-9])([A-Z0-9]*[A-Z][A-Z0-9]*)(?:['’]?s)?(?![A-Za-z0-9])", re.sub(r"```(?!mermaid).*?```", "", f.read_text(), flags=re.S)) if len(m[1]) > 1)
word = lambda w: w in WORDS or re.fullmatch("(?=.*[AEIOUY])[A-Z]{6,}", w)
for title, ok in (("letter by letter", lambda w: not word(w)), ("as a word", word)): print(f"{title}:", " ".join(w for w, _ in seen.most_common() if ok(w)), "\n")
