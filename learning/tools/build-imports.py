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
rows = ",\n".join(f'    "lab/{n}": "./{f}?v={old}a"' for n, f in names.items())
page = re.sub(r'(<script type="importmap">\n)[\s\S]*?(\n  </script>)', lambda m: m[1] + '  { "imports": {\n' + rows + "\n  } }" + m[2], page)
# The files the first page needs, so that the browser asks for all of them at once instead of one after the other
need, todo = [], ["main"]
while todo:
    n = todo.pop(0)
    if n in need: continue
    need.append(n); todo += re.findall(r'^(?:import|export)[^;]*?"lab/([\w-]+)"', open(names[n]).read(), re.M)
pre = "\n".join(f'  <link rel="modulepreload" href="{names[n]}?v={old}a" />' for n in need)
page = re.sub(r"\n  <!-- first files -->[\s\S]*?<!-- /first files -->", "", page).replace("\n</head>", f"\n  <!-- first files -->\n{pre}\n  <!-- /first files -->\n</head>", 1)
print(len(need), "files for the first page")
open("index.html", "w").write(page.replace(old + "a", new + "a")); open("js/app/core.js", "w").write(core.replace(old + "a", new + "a"))
print(f"{len(names)} script files, version {new}a")
