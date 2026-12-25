#!/usr/bin/env python3
"""Writes the list of script names ("lab/<name>") in learning/index.html and gives every file a new version number,
so that browsers load the new files. Run it before every commit that changes the site:
    python3 learning/tools/build-imports.py          keep the version (after adding or renaming a script file)
    python3 learning/tools/build-imports.py --new    a new version, before publishing"""
import glob, os, re, sys
HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(HERE)
core, page = open("js/app/core.js").read(), open("index.html").read()
old = re.search(r'V = "(\d+)a"', core)[1]; new = str(int(old) + 1) if "--new" in sys.argv else old
# Which Azure services have a real screen (shots/shots.json), for js/app/real-screens.js
import json
have = {}
for x in json.load(open("shots/shots.json")):
    if x["cloud"] == "Azure": have[x["service"]] = have.get(x["service"], 0) + 1
open("js/data/shot-names.js", "w").write("/* Written by tools/build-imports.py: Azure service -> number of real screens in shots/ */\nexport const SHOTS = " + json.dumps(have) + ";\n")
names = {}
for d in ("data", "app", "lessons", "voice"):
    for f in sorted(glob.glob(f"js/{d}/*.js")):
        n = os.path.basename(f)[:-3]
        if n.endswith("-worker"): continue                   # it runs on its own, nobody imports it
        if n in names: sys.exit(f"two files with the name {n}: {names[n]} and {f}")
        names[n] = f
used = {m for f in names.values() for m in re.findall(r'(?:from|import) "lab/([\w-]+)"', open(f).read())}
if used - set(names): sys.exit(f"imported but missing: {used - set(names)}")
# The files the first page needs, so that the browser asks for all of them at once instead of one after the other
need, todo = [], ["main"]
while todo:
    n = todo.pop(0)
    if n in need: continue
    need.append(n); todo += re.findall(r'^(?:import|export)[^;]*?"lab/([\w-]+)"', open(names[n]).read(), re.M)
# The live site gets these as one script and one style file: many small files make a first visit slow, because the page waits
# for the slowest of them. js/first.js holds the text of each script; the small script in index.html turns it into modules again.
# On this computer (localhost) the page uses the separate files, so a change shows at once.
alone = [n for n in need if "import.meta" in open(names[n]).read()]      # needs its own address
first = {n: open(names[n]).read().replace(old + "a", new + "a") for n in need if n not in alone}
open("js/first.js", "w").write("/* Written by tools/build-imports.py, don't edit */\nlabStart(" + json.dumps(first, ensure_ascii=False, separators=(",", ":")).replace("\u2028", "\\u2028").replace("\u2029", "\\u2029") + ");\n")
sheets = json.loads(re.search(r"labStyles = (\[.*?\])", page)[1])
if any(re.search(r"url\((?![\"']?(#|data:|https:))|@import", open(f).read()) for f in sheets): sys.exit("a style file with an own address can't go into css/first.css")
open("css/first.css", "w").write("/* Written by tools/build-imports.py, don't edit */\n" + "\n".join(open(f).read() for f in sheets))
page = re.sub(r"labFiles = \{.*?\}", lambda m: "labFiles = " + json.dumps(names, separators=(",", ":")), page)
print(len(need), "files for the first page")
open("index.html", "w").write(page.replace(old + "a", new + "a")); open("js/app/core.js", "w").write(core.replace(old + "a", new + "a"))
print(f"{len(names)} script files, version {new}a")
